// Architecture diagram generator.
//
// Summarises the project's file/layer/chunk structure and asks an LLM to
// emit a Mermaid `graph TD` block. Output is a fenced ```mermaid code block
// so it renders anywhere the chat renderer handles mermaid.
//
// Design notes:
//   - We feed the LLM compact, structured facts (layer + fileType + top
//     components), not raw source. Cheap, fast, and keeps the model focused.
//   - We cap the diagram at ~20 nodes; bigger graphs are unreadable.
//   - We strip stray prose and extract the first ```mermaid ... ``` block
//     so the response is always a clean string.
//   - On any failure, we return a minimal fallback diagram built from
//     layers alone so the UI never shows an empty box.

import { getOpenAI } from '../config/openai';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

export interface ArchitectureDiagram {
  mermaid: string;          // the raw ```mermaid code block text (no fences)
  markdown: string;         // full markdown including fences, ready to render
  stats: {
    files: number;
    layers: string[];
    fileTypes: string[];
  };
  model: string;
  durationMs: number;
}

const MAX_COMPONENTS_PER_LAYER = 6;

const SYSTEM_PROMPT = `You are a software architect. Produce a concise Mermaid \`graph TD\` diagram
describing the high-level architecture of a codebase.

Strict rules:
- Use ONLY Mermaid \`graph TD\` syntax. No other diagram types.
- Between 6 and 20 nodes total. Fewer is better than cluttered.
- Group related components using Mermaid subgraphs, one per architectural layer.
- Node labels are short (≤3 words). Prefer proper names (e.g. AuthController, UserRepo).
- Edges should represent real call/data dependencies implied by layer roles
  (e.g. controller → service → repository → database).
- Do NOT invent components that are not in the provided summary.
- Output ONLY a single fenced \`\`\`mermaid ... \`\`\` code block. No prose before or after.`;

interface LayerSummary {
  layer: string;
  fileTypes: Array<{ fileType: string; count: number; examples: string[] }>;
  totalFiles: number;
}

export async function generateArchitectureDiagram(projectId: string): Promise<ArchitectureDiagram> {
  const startTime = Date.now();

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true, status: true },
  });
  if (!project) throw new Error('Project not found');
  if (project.status !== 'READY') throw new Error(`Project is not ready (status: ${project.status})`);

  // Pull all files + their top-named chunks. Limit chunk names per file
  // so the prompt stays small on large repos.
  const files = await prisma.codeFile.findMany({
    where: { projectId },
    select: {
      path: true,
      layer: true,
      fileType: true,
      language: true,
      chunks: {
        where: { chunkName: { not: null } },
        select: { chunkName: true, chunkType: true },
        take: 5,
      },
    },
  });

  if (files.length === 0) throw new Error('No files found for this project');

  const summary = buildLayerSummary(files);
  const stats = {
    files: files.length,
    layers: summary.map((l) => l.layer),
    fileTypes: Array.from(new Set(files.map((f) => f.fileType))),
  };

  const userPrompt = renderUserPrompt(project.name, summary);

  const model = env.OPENAI_CHAT_MODEL_LARGE;
  try {
    const openai = getOpenAI();
    const completion = await openai.chat.completions.create({
      model,
      temperature: 0.1,
      max_tokens: 900,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    });
    const raw = completion.choices[0]?.message.content ?? '';
    const mermaid = extractMermaid(raw) ?? fallbackDiagram(summary);
    const markdown = `\`\`\`mermaid\n${mermaid}\n\`\`\``;
    const durationMs = Date.now() - startTime;
    logger.info({ projectId, layers: stats.layers.length, durationMs }, 'Architecture diagram generated');
    return { mermaid, markdown, stats, model, durationMs };
  } catch (err) {
    logger.warn({ err, projectId }, 'Diagram LLM call failed — using fallback');
    const mermaid = fallbackDiagram(summary);
    return {
      mermaid,
      markdown: `\`\`\`mermaid\n${mermaid}\n\`\`\``,
      stats,
      model: 'fallback',
      durationMs: Date.now() - startTime,
    };
  }
}

// ------------------------------------------------------------------
// Summarisation
// ------------------------------------------------------------------

function buildLayerSummary(
  files: Array<{ path: string; layer: string; fileType: string; chunks: Array<{ chunkName: string | null; chunkType: string }> }>
): LayerSummary[] {
  const byLayer = new Map<string, Map<string, { count: number; examples: Set<string> }>>();

  for (const f of files) {
    if (!byLayer.has(f.layer)) byLayer.set(f.layer, new Map());
    const types = byLayer.get(f.layer)!;
    if (!types.has(f.fileType)) types.set(f.fileType, { count: 0, examples: new Set() });
    const bucket = types.get(f.fileType)!;
    bucket.count += 1;
    // Prefer a named chunk (class/function); else fall back to a compact filename.
    const firstNamed = f.chunks.find((c) => c.chunkName)?.chunkName;
    const label = firstNamed ?? fileBaseName(f.path);
    if (bucket.examples.size < MAX_COMPONENTS_PER_LAYER) bucket.examples.add(label);
  }

  const layerOrder = ['api', 'domain', 'data', 'infrastructure', 'ui', 'test', 'config', 'other'];
  return Array.from(byLayer.entries())
    .map(([layer, types]) => ({
      layer,
      totalFiles: Array.from(types.values()).reduce((s, t) => s + t.count, 0),
      fileTypes: Array.from(types.entries()).map(([fileType, { count, examples }]) => ({
        fileType,
        count,
        examples: Array.from(examples),
      })),
    }))
    .sort((a, b) => {
      const ai = layerOrder.indexOf(a.layer);
      const bi = layerOrder.indexOf(b.layer);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
}

function fileBaseName(p: string): string {
  const base = p.split('/').pop() ?? p;
  return base.replace(/\.[^.]+$/, '');
}

function renderUserPrompt(projectName: string, summary: LayerSummary[]): string {
  const lines: string[] = [];
  lines.push(`Project: ${projectName}`);
  lines.push('');
  lines.push('Architectural summary (layer → fileType → components):');
  for (const l of summary) {
    lines.push(`\n[${l.layer}]  (${l.totalFiles} files)`);
    for (const t of l.fileTypes) {
      const ex = t.examples.slice(0, MAX_COMPONENTS_PER_LAYER).join(', ');
      lines.push(`  - ${t.fileType} ×${t.count}: ${ex}`);
    }
  }
  lines.push('');
  lines.push('Produce the Mermaid diagram now. Remember: one ```mermaid fenced block, no prose.');
  return lines.join('\n');
}

// ------------------------------------------------------------------
// Mermaid extraction + fallback
// ------------------------------------------------------------------

function extractMermaid(raw: string): string | null {
  const fenced = raw.match(/```(?:mermaid)?\s*\n([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : raw).trim();
  if (!body) return null;
  // Require a graph directive to avoid shipping stray prose.
  if (!/^(graph|flowchart)\s+(TD|TB|LR|BT|RL)/im.test(body)) return null;
  return body;
}

function fallbackDiagram(summary: LayerSummary[]): string {
  const lines: string[] = ['graph TD'];
  const nodeIds = new Map<string, string>();
  let counter = 0;
  const id = (label: string) => {
    if (!nodeIds.has(label)) {
      nodeIds.set(label, `n${++counter}`);
    }
    return nodeIds.get(label)!;
  };

  for (const l of summary) {
    lines.push(`  subgraph ${l.layer}`);
    for (const t of l.fileTypes) {
      for (const ex of t.examples.slice(0, 3)) {
        lines.push(`    ${id(ex)}["${escapeLabel(ex)}"]`);
      }
    }
    lines.push(`  end`);
  }

  // Connect adjacent layers with a single representative edge each.
  for (let i = 0; i < summary.length - 1; i++) {
    const fromType = summary[i].fileTypes[0];
    const toType = summary[i + 1].fileTypes[0];
    if (fromType?.examples[0] && toType?.examples[0]) {
      lines.push(`  ${id(fromType.examples[0])} --> ${id(toType.examples[0])}`);
    }
  }
  return lines.join('\n');
}

function escapeLabel(s: string): string {
  return s.replace(/"/g, "'").slice(0, 40);
}
