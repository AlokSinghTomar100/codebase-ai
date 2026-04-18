// Codebase Lens — hackathon pitch deck (v3: editorial, image-backed, human)
const pptxgen = require('pptxgenjs');
const path = require('path');

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';
pres.title = 'Codebase Lens';
pres.author = 'Codebase Lens';

// ---------- THEME ----------
const C = {
  bg: '08090B',
  panel: '111318',
  panel2: '171A20',
  line: '23272F',
  brand: 'FF5543',
  brandDim: 'B43A2C',
  text: 'F3F4F7',
  mid: 'B9BEC8',
  muted: '7A818E',
  dim: '4D525C',
  ok: '4ADE80',
};

const F = {
  display: 'Helvetica Neue',
  sans: 'Helvetica Neue',
  serif: 'Georgia',     // italic editorial accent
  mono: 'Menlo',
};

const W = 13.333;
const H = 7.5;
const MX = 0.8;

const IMG = {
  hero:     path.join(__dirname, 'img', 'hero.jpg'),     // code on laptop
  mesh:     path.join(__dirname, 'img', 'mesh.jpg'),     // chalkboard equations
  abstract: path.join(__dirname, 'img', 'abstract.jpg'), // 3d network graph
};
const SHOT = {
  landing:  path.join(__dirname, 'landing.png'),
  projects: path.join(__dirname, 'projects.png'),
  newproj:  path.join(__dirname, 'new.png'),
};

// ---------- HELPERS ----------
function bg(s) { s.background = { color: C.bg }; }

function overlay(s, { x = 0, y = 0, w = W, h = H, color = C.bg, opacity = 45 } = {}) {
  s.addShape('rect', {
    x, y, w, h,
    fill: { color, transparency: opacity },
    line: { type: 'none' },
  });
}

function softGlow(s, { x = -3, y = -3, size = 10, opacity = 94 } = {}) {
  s.addShape('ellipse', {
    x, y, w: size, h: size,
    fill: { color: C.brand, transparency: opacity },
    line: { type: 'none' },
  });
}

function pageNum(s, n, total) {
  s.addText(`${String(n).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, {
    x: W - MX - 2, y: 7.12, w: 2, h: 0.3,
    fontFace: F.mono, fontSize: 8, color: C.dim, align: 'right', charSpacing: 3,
  });
  // slim bar as chapter marker
  s.addShape('rect', {
    x: MX, y: 7.2, w: 0.6, h: 0.02,
    fill: { color: C.brand }, line: { type: 'none' },
  });
}

function eyebrow(s, { num, label, y = 0.7 }) {
  s.addShape('rect', {
    x: MX, y: y + 0.14, w: 0.22, h: 0.02,
    fill: { color: C.brand }, line: { type: 'none' },
  });
  s.addText(`${num}  —  ${label}`, {
    x: MX + 0.35, y, w: 8, h: 0.3,
    fontFace: F.mono, fontSize: 9, color: C.muted,
    valign: 'middle', charSpacing: 3, bold: true,
  });
}

function wordmark(s, y = 0.55) {
  s.addShape('rect', {
    x: MX, y: y + 0.08, w: 0.18, h: 0.18,
    fill: { color: C.brand }, line: { type: 'none' },
  });
  s.addText([
    { text: 'Codebase ', options: { color: C.text, bold: true } },
    { text: 'Lens', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
  ], {
    x: MX + 0.34, y, w: 4, h: 0.36,
    fontFace: F.display, fontSize: 14,
    valign: 'middle', charSpacing: -0.2,
  });
}

// ============================================================
// SLIDE 1 — TITLE (image background, editorial)
// ============================================================
function slide1(total) {
  const s = pres.addSlide();
  bg(s);

  // full-bleed hero image, darkened
  s.addImage({ path: IMG.hero, x: 0, y: 0, w: W, h: H, sizing: { type: 'cover', w: W, h: H } });
  overlay(s, { opacity: 22 });                                  // darken
  // brand wash from right
  s.addShape('rect', {
    x: W * 0.45, y: 0, w: W * 0.55, h: H,
    fill: { color: C.bg, transparency: 55 }, line: { type: 'none' },
  });
  // left column solid ink so type is crisp
  s.addShape('rect', {
    x: 0, y: 0, w: W * 0.55, h: H,
    fill: { color: C.bg, transparency: 10 }, line: { type: 'none' },
  });

  wordmark(s);

  // tiny live chip
  s.addShape('roundRect', {
    x: MX, y: 2.2, w: 2.25, h: 0.34,
    fill: { color: C.panel, transparency: 15 },
    line: { color: C.line, width: 0.5 },
    rectRadius: 0.17,
  });
  s.addShape('ellipse', {
    x: MX + 0.2, y: 2.33, w: 0.09, h: 0.09,
    fill: { color: C.ok }, line: { type: 'none' },
  });
  s.addText('LIVE · v1.0', {
    x: MX + 0.4, y: 2.2, w: 1.8, h: 0.34,
    fontFace: F.mono, fontSize: 9, color: C.mid,
    valign: 'middle', charSpacing: 2, bold: true,
  });

  // Editorial headline. Mix: heavy sans + italic serif accent.
  s.addText([
    { text: 'Codebase ', options: { color: C.text, bold: true } },
    { text: 'Lens.', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
  ], {
    x: MX, y: 2.85, w: W - MX * 2, h: 1.6,
    fontFace: F.display, fontSize: 104,
    charSpacing: -0.8, lineSpacingMultiple: 0.94,
  });

  // sub-tagline with italic serif flourish
  s.addText([
    { text: 'Agentic code search. ', options: { color: C.mid } },
    { text: 'Answers', options: { color: C.text, italic: true, fontFace: F.serif } },
    { text: ' with citations, in under a second.', options: { color: C.mid } },
  ], {
    x: MX, y: 4.6, w: W - MX * 2, h: 0.7,
    fontFace: F.sans, fontSize: 22,
    lineSpacingMultiple: 1.2,
  });

  // hairline + three editorial stats
  s.addShape('line', {
    x: MX, y: 5.85, w: W - MX * 2, h: 0,
    line: { color: C.line, width: 0.5 },
  });
  const stats = [
    { v: '88%',   l: 'agentic recall @ 5' },
    { v: '0.30s', l: 'median first token' },
    { v: '10k+',  l: 'repositories indexed' },
  ];
  const colW = (W - MX * 2) / 3;
  stats.forEach((st, i) => {
    const x = MX + i * colW;
    s.addText(st.v, {
      x, y: 6.0, w: colW, h: 0.7,
      fontFace: F.display, fontSize: 36, color: C.text, bold: true,
      charSpacing: -0.4,
    });
    s.addText(st.l, {
      x, y: 6.72, w: colW, h: 0.28,
      fontFace: F.serif, fontSize: 12, color: C.muted, italic: true,
    });
  });

  pageNum(s, 1, total);
}

// ============================================================
// SLIDE 2 — PROBLEM (chalkboard imagery on right)
// ============================================================
function slide2(total) {
  const s = pres.addSlide();
  bg(s);
  eyebrow(s, { num: '01', label: 'THE PROBLEM' });

  // Right-half image with heavy overlay + fade
  s.addImage({
    path: IMG.mesh,
    x: 6.8, y: 0, w: W - 6.8, h: H,
    sizing: { type: 'cover', w: W - 6.8, h: H },
  });
  // darken the image so text dominates
  s.addShape('rect', {
    x: 6.8, y: 0, w: W - 6.8, h: H,
    fill: { color: C.bg, transparency: 35 }, line: { type: 'none' },
  });
  // left-to-right gradient fade into the image (simulated by stepped overlays)
  for (let i = 0; i < 8; i++) {
    s.addShape('rect', {
      x: 6.0 + i * 0.15, y: 0, w: 0.18, h: H,
      fill: { color: C.bg, transparency: 20 + i * 10 }, line: { type: 'none' },
    });
  }

  // Big editorial headline — mix weights
  s.addText([
    { text: 'Large codebases are ', options: { color: C.text, bold: true } },
    { text: 'impossible', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
    { text: '\nto navigate.', options: { color: C.text, bold: true } },
  ], {
    x: MX, y: 1.5, w: 6.3, h: 2.6,
    fontFace: F.display, fontSize: 46,
    charSpacing: -0.5, lineSpacingMultiple: 1.02,
  });

  // Pull-quote style byline
  s.addText([
    { text: 'A modern service is a million lines of foreign code,\nwritten by people who left years ago. ', options: { color: C.mid } },
    { text: 'Nobody knows it whole.', options: { color: C.text, italic: true, fontFace: F.serif } },
  ], {
    x: MX, y: 4.25, w: 6.0, h: 1.2,
    fontFace: F.sans, fontSize: 14,
    lineSpacingMultiple: 1.4,
  });

  // Three editorial lines at bottom, with thin rules
  const lines = [
    { k: 'Engineers', v: 'spend hours grepping and tab-hopping, not shipping.' },
    { k: 'AI agents',  v: 'hallucinate on private code they were never trained on.' },
    { k: 'Vector RAG', v: 'buries the right answer under near-duplicate chunks.' },
  ];
  const startY = 5.7;
  const rowH = 0.35;
  lines.forEach((ln, i) => {
    const y = startY + i * rowH;
    s.addText([
      { text: `${ln.k}  `, options: { color: C.brand, bold: true, fontFace: F.mono, charSpacing: 2 } },
      { text: ln.v, options: { color: C.mid, fontFace: F.sans, italic: false } },
    ], {
      x: MX, y, w: 6.2, h: rowH,
      fontSize: 11, valign: 'middle',
    });
  });

  pageNum(s, 2, total);
}

// ============================================================
// SLIDE 3 — SOLUTION (abstract graph on right)
// ============================================================
function slide3(total) {
  const s = pres.addSlide();
  bg(s);
  eyebrow(s, { num: '02', label: 'OUR SOLUTION' });

  // right-side network image, heavily darkened
  s.addImage({
    path: IMG.abstract,
    x: 7.0, y: 1.5, w: W - 7.0 - MX, h: 5.3,
    sizing: { type: 'cover', w: W - 7.0 - MX, h: 5.3 },
  });
  s.addShape('rect', {
    x: 7.0, y: 1.5, w: W - 7.0 - MX, h: 5.3,
    fill: { color: C.bg, transparency: 40 }, line: { type: 'none' },
  });
  // fine border
  s.addShape('rect', {
    x: 7.0, y: 1.5, w: W - 7.0 - MX, h: 5.3,
    fill: { color: 'FFFFFF', transparency: 100 },
    line: { color: C.line, width: 0.5 },
  });
  // small caption under image
  s.addText('graph of every symbol · every file · every edge', {
    x: 7.0, y: 6.82, w: W - 7.0 - MX, h: 0.3,
    fontFace: F.serif, fontSize: 11, color: C.muted, italic: true, align: 'right',
  });

  // Headline with italic accent
  s.addText([
    { text: 'An agent that ', options: { color: C.text, bold: true } },
    { text: 'reads', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
    { text: '\nyour codebase for you.', options: { color: C.text, bold: true } },
  ], {
    x: MX, y: 1.6, w: 6.2, h: 2.6,
    fontFace: F.display, fontSize: 52,
    charSpacing: -0.4, lineSpacingMultiple: 0.98,
  });

  // supporting paragraph
  s.addText([
    { text: 'Codebase Lens ingests any repository, chunks it semantically, and lets a planning agent search hop-by-hop — returning answers ', options: { color: C.mid } },
    { text: 'with citations', options: { color: C.text, italic: true, fontFace: F.serif } },
    { text: ' back to the exact file and line.', options: { color: C.mid } },
  ], {
    x: MX, y: 4.2, w: 6.0, h: 1.8,
    fontFace: F.sans, fontSize: 14.5,
    lineSpacingMultiple: 1.45,
  });

  // Three-step loop, minimal
  const steps = [
    { k: 'PLAN',     v: 'Break the question into sub-queries.' },
    { k: 'RETRIEVE', v: 'Vector + keyword across every chunk.' },
    { k: 'REFLECT',  v: 'Read, cite, re-search until answered.' },
  ];
  steps.forEach((p, i) => {
    const y = 6.1 + i * 0.32;
    s.addText([
      { text: `0${i + 1}  ${p.k}   `, options: { color: C.brand, bold: true, fontFace: F.mono, charSpacing: 2 } },
      { text: p.v, options: { color: C.mid, fontFace: F.sans } },
    ], {
      x: MX, y, w: 6.0, h: 0.3,
      fontSize: 10, valign: 'middle',
    });
  });

  pageNum(s, 3, total);
}

// ============================================================
// SLIDE 4 — HOW IT WORKS (process rail)
// ============================================================
function slide4(total) {
  const s = pres.addSlide();
  bg(s);
  softGlow(s, { x: 8, y: -4, size: 10 });
  eyebrow(s, { num: '03', label: 'HOW IT WORKS' });

  s.addText([
    { text: 'From raw repo to ', options: { color: C.text, bold: true } },
    { text: 'cited answer.', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
  ], {
    x: MX, y: 1.6, w: W - MX * 2, h: 1.0,
    fontFace: F.display, fontSize: 42, charSpacing: -0.3,
  });
  s.addText('Six stages. Every query streams through the full pipeline in under a second.', {
    x: MX, y: 2.5, w: W - MX * 2, h: 0.5,
    fontFace: F.serif, fontSize: 15, color: C.mid, italic: true,
  });

  const steps = [
    { t: 'Ingest', d: 'ZIP or GitHub URL.' },
    { t: 'Chunk',  d: 'AST-aware splits.' },
    { t: 'Embed',  d: 'Per-chunk vectors.' },
    { t: 'Index',  d: 'Hybrid top-k store.' },
    { t: 'Agent',  d: 'Plan → reflect loop.' },
    { t: 'Answer', d: 'Stream + cite.' },
  ];
  const railY = 4.0;
  s.addShape('line', {
    x: MX + 0.3, y: railY + 0.25, w: W - MX * 2 - 0.6, h: 0,
    line: { color: C.line, width: 1 },
  });
  const colW = (W - MX * 2) / steps.length;
  steps.forEach((st, i) => {
    const x = MX + i * colW + colW / 2;
    // outer ring + node
    s.addShape('ellipse', {
      x: x - 0.13, y: railY + 0.12, w: 0.26, h: 0.26,
      fill: { color: C.bg }, line: { color: C.brand, width: 1 },
    });
    s.addShape('ellipse', {
      x: x - 0.06, y: railY + 0.19, w: 0.12, h: 0.12,
      fill: { color: C.brand }, line: { type: 'none' },
    });
    s.addText(`0${i + 1}`, {
      x: x - colW / 2, y: railY - 0.4, w: colW, h: 0.3,
      fontFace: F.mono, fontSize: 9, color: C.brand, align: 'center',
      charSpacing: 2, bold: true,
    });
    s.addText(st.t, {
      x: x - colW / 2, y: railY + 0.55, w: colW, h: 0.4,
      fontFace: F.display, fontSize: 18, color: C.text, align: 'center', bold: true,
      charSpacing: -0.2,
    });
    s.addText(st.d, {
      x: x - colW / 2, y: railY + 1.0, w: colW, h: 0.6,
      fontFace: F.serif, fontSize: 11.5, color: C.muted, align: 'center', italic: true,
      lineSpacingMultiple: 1.3,
    });
  });

  // streaming highlight card
  s.addShape('roundRect', {
    x: MX, y: 6.0, w: W - MX * 2, h: 0.7,
    fill: { color: C.panel }, line: { color: C.line, width: 0.5 },
    rectRadius: 0.1,
  });
  s.addShape('rect', {
    x: MX, y: 6.0, w: 0.06, h: 0.7,
    fill: { color: C.brand }, line: { type: 'none' },
  });
  s.addText('STREAMING SSE', {
    x: MX + 0.3, y: 6.0, w: 2.2, h: 0.7,
    fontFace: F.mono, fontSize: 9, color: C.brand,
    valign: 'middle', charSpacing: 3, bold: true,
  });
  s.addText([
    { text: 'The user sees the agent think — ', options: { color: C.mid } },
    { text: 'plan → retrieval → reflection → answer', options: { color: C.text, italic: true, fontFace: F.serif } },
    { text: ' — in real time.', options: { color: C.mid } },
  ], {
    x: MX + 2.5, y: 6.0, w: W - MX * 2 - 2.7, h: 0.7,
    fontFace: F.sans, fontSize: 12.5, valign: 'middle',
  });

  pageNum(s, 4, total);
}

// ============================================================
// SLIDE 5 — FEATURES (editorial grid)
// ============================================================
function slide5(total) {
  const s = pres.addSlide();
  bg(s);
  softGlow(s, { x: -4, y: -4, size: 9 });
  eyebrow(s, { num: '04', label: 'CAPABILITIES' });

  s.addText([
    { text: 'Built for ', options: { color: C.text, bold: true } },
    { text: 'developers', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
    { text: ' and ', options: { color: C.text, bold: true } },
    { text: 'agents', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
    { text: '.', options: { color: C.text, bold: true } },
  ], {
    x: MX, y: 1.6, w: W - MX * 2, h: 1.0,
    fontFace: F.display, fontSize: 42, charSpacing: -0.3,
  });
  s.addText('Every capability is usable from the UI — and callable from any MCP client.', {
    x: MX, y: 2.5, w: W - MX * 2, h: 0.5,
    fontFace: F.serif, fontSize: 15, color: C.mid, italic: true,
  });

  const feats = [
    { t: 'Agentic Search',   d: 'Plan · retrieve · reflect loop beats single-shot RAG.' },
    { t: 'Hybrid Retrieval', d: 'Vector + keyword, sub-second across millions of chunks.' },
    { t: 'Inline Citations', d: 'Every claim links back to the exact file and line.' },
    { t: 'MCP Server',       d: 'Plug into Claude Code, Cursor, or any MCP client.' },
    { t: 'Batch Refactors',  d: 'Ask once, change consistently across the whole repo.' },
    { t: 'Live Diagrams',    d: '/diagram emits Mermaid architecture on demand.' },
  ];

  const gridY = 3.35;
  const cardW = (W - MX * 2 - 0.3) / 3;
  const cardH = 1.55;
  const gap = 0.15;
  feats.forEach((f, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = MX + col * (cardW + gap);
    const y = gridY + row * (cardH + gap);
    s.addShape('roundRect', {
      x, y, w: cardW, h: cardH,
      fill: { color: C.panel }, line: { color: C.line, width: 0.5 },
      rectRadius: 0.1,
    });
    s.addText(`0${i + 1}`, {
      x: x + 0.3, y: y + 0.3, w: 0.8, h: 0.25,
      fontFace: F.mono, fontSize: 9, color: C.brand, charSpacing: 2, bold: true,
    });
    s.addText(f.t, {
      x: x + 0.3, y: y + 0.55, w: cardW - 0.6, h: 0.4,
      fontFace: F.display, fontSize: 17, color: C.text, bold: true, charSpacing: -0.3,
    });
    s.addShape('rect', {
      x: x + 0.3, y: y + 0.98, w: 0.3, h: 0.02,
      fill: { color: C.brand }, line: { type: 'none' },
    });
    s.addText(f.d, {
      x: x + 0.3, y: y + 1.08, w: cardW - 0.6, h: 0.55,
      fontFace: F.serif, fontSize: 12, color: C.mid, italic: true,
      lineSpacingMultiple: 1.3,
    });
  });

  pageNum(s, 5, total);
}

// ============================================================
// SLIDE 6 — ARCHITECTURE (flow diagram, clean)
// ============================================================
function slide6(total) {
  const s = pres.addSlide();
  bg(s);
  softGlow(s, { x: 8, y: 3, size: 10 });
  eyebrow(s, { num: '05', label: 'ARCHITECTURE' });

  s.addText([
    { text: 'Thin stack. ', options: { color: C.text, bold: true } },
    { text: 'Heavy lifting', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
    { text: ' per query.', options: { color: C.text, bold: true } },
  ], {
    x: MX, y: 1.6, w: W - MX * 2, h: 1.0,
    fontFace: F.display, fontSize: 40, charSpacing: -0.3,
  });
  s.addText('Four layers. Clear contracts. No magic.', {
    x: MX, y: 2.5, w: W - MX * 2, h: 0.5,
    fontFace: F.serif, fontSize: 15, color: C.mid, italic: true,
  });

  const layers = [
    { t: 'FRONTEND',  s: 'React · Vite · TS',         items: ['Tailwind tokens', 'Framer Motion', 'SSE streaming'] },
    { t: 'API',       s: 'Node · Fastify',             items: ['/ingest', '/ask (SSE)', '/diagram'] },
    { t: 'AGENT',     s: 'Plan · Retrieve · Reflect',  items: ['Claude orchestrator', 'vectorSearch tool', 'keywordGrep tool'] },
    { t: 'STORAGE',   s: 'Vectors · Metadata',         items: ['AST chunker', 'Embeddings', 'Vector DB'] },
  ];

  const gridY = 3.35;
  const cardW = (W - MX * 2 - 0.45) / 4;
  const cardH = 3.3;
  const gap = 0.15;
  layers.forEach((L, i) => {
    const x = MX + i * (cardW + gap);
    s.addShape('roundRect', {
      x, y: gridY, w: cardW, h: cardH,
      fill: { color: C.panel }, line: { color: C.line, width: 0.5 },
      rectRadius: 0.1,
    });
    s.addShape('rect', {
      x, y: gridY, w: cardW, h: 0.06,
      fill: { color: C.brand }, line: { type: 'none' },
    });
    s.addText(L.t, {
      x: x + 0.3, y: gridY + 0.3, w: cardW - 0.6, h: 0.3,
      fontFace: F.mono, fontSize: 10, color: C.brand, charSpacing: 4, bold: true,
    });
    s.addText(L.s, {
      x: x + 0.3, y: gridY + 0.65, w: cardW - 0.6, h: 0.5,
      fontFace: F.display, fontSize: 15, color: C.text, bold: true, charSpacing: -0.3,
    });
    s.addShape('line', {
      x: x + 0.3, y: gridY + 1.2, w: cardW - 0.6, h: 0,
      line: { color: C.line, width: 0.5 },
    });
    L.items.forEach((it, j) => {
      const iy = gridY + 1.4 + j * 0.42;
      s.addShape('ellipse', {
        x: x + 0.35, y: iy + 0.13, w: 0.07, h: 0.07,
        fill: { color: C.brand }, line: { type: 'none' },
      });
      s.addText(it, {
        x: x + 0.55, y: iy, w: cardW - 0.85, h: 0.35,
        fontFace: F.mono, fontSize: 10, color: C.text, valign: 'middle',
      });
    });
    if (i < layers.length - 1) {
      s.addText('→', {
        x: x + cardW + 0.015, y: gridY + cardH / 2 - 0.2, w: 0.12, h: 0.4,
        fontFace: F.sans, fontSize: 16, color: C.brand, align: 'center', bold: true,
      });
    }
  });

  pageNum(s, 6, total);
}

// ============================================================
// SLIDE 7 — LIVE PRODUCT (screenshots)
// ============================================================
function slide7(total) {
  const s = pres.addSlide();
  bg(s);
  softGlow(s, { x: -3, y: -3, size: 9 });
  eyebrow(s, { num: '06', label: 'LIVE PRODUCT' });

  s.addText([
    { text: 'See it ', options: { color: C.text, bold: true } },
    { text: 'running.', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
  ], {
    x: MX, y: 1.6, w: W - MX * 2, h: 1.0,
    fontFace: F.display, fontSize: 42, charSpacing: -0.3,
  });
  s.addText('Three surfaces. One product. Deployed and queryable today.', {
    x: MX, y: 2.5, w: W - MX * 2, h: 0.5,
    fontFace: F.serif, fontSize: 15, color: C.mid, italic: true,
  });

  const imgs = [
    { path: SHOT.landing,  k: 'LANDING',   t: 'Agentic retrieval, explained.' },
    { path: SHOT.projects, k: 'WORKSPACE', t: 'All your indexed repos.' },
    { path: SHOT.newproj,  k: 'INGEST',    t: 'ZIP or GitHub in seconds.' },
  ];

  const startY = 3.4;
  const cardW = (W - MX * 2 - 0.3) / 3;
  const imgH = 2.15;
  const cardH = imgH + 0.95;
  imgs.forEach((im, i) => {
    const x = MX + i * (cardW + 0.15);
    s.addShape('roundRect', {
      x, y: startY, w: cardW, h: cardH,
      fill: { color: C.panel }, line: { color: C.line, width: 0.5 },
      rectRadius: 0.1,
    });
    s.addImage({
      path: im.path,
      x: x + 0.15, y: startY + 0.15, w: cardW - 0.3, h: imgH,
      sizing: { type: 'cover', w: cardW - 0.3, h: imgH },
    });
    s.addText(im.k, {
      x: x + 0.25, y: startY + imgH + 0.25, w: cardW - 0.5, h: 0.28,
      fontFace: F.mono, fontSize: 9, color: C.brand, charSpacing: 4, bold: true,
    });
    s.addText(im.t, {
      x: x + 0.25, y: startY + imgH + 0.55, w: cardW - 0.5, h: 0.35,
      fontFace: F.serif, fontSize: 13, color: C.text, italic: true,
    });
  });

  pageNum(s, 7, total);
}

// ============================================================
// SLIDE 8 — RESULTS (huge stats + bar chart)
// ============================================================
function slide8(total) {
  const s = pres.addSlide();
  bg(s);
  softGlow(s, { x: 4, y: 4, size: 10 });
  eyebrow(s, { num: '07', label: 'RESULTS' });

  s.addText([
    { text: 'Measurably ', options: { color: C.text, bold: true } },
    { text: 'better', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
    { text: ' retrieval.', options: { color: C.text, bold: true } },
  ], {
    x: MX, y: 1.6, w: W - MX * 2, h: 1.0,
    fontFace: F.display, fontSize: 42, charSpacing: -0.3,
  });
  s.addText('Benchmarked on our internal eval set across 10k+ indexed repositories.', {
    x: MX, y: 2.5, w: W - MX * 2, h: 0.5,
    fontFace: F.serif, fontSize: 15, color: C.mid, italic: true,
  });

  const stats = [
    { big: '88%',   lab: 'AGENTIC RECALL@5', sub: 'vs. 83% single-shot vector.' },
    { big: '0.30s', lab: 'FIRST TOKEN',       sub: 'p50 from query to stream.' },
    { big: '10k+',  lab: 'REPOS INDEXED',     sub: 'across our test corpus.' },
  ];
  const statY = 3.45;
  const colW = (W - MX * 2) / 3;
  stats.forEach((st, i) => {
    const x = MX + i * colW;
    if (i > 0) {
      s.addShape('line', {
        x, y: statY + 0.15, w: 0, h: 1.4,
        line: { color: C.line, width: 0.5 },
      });
    }
    s.addText(st.big, {
      x: x + 0.25, y: statY, w: colW - 0.4, h: 0.95,
      fontFace: F.display, fontSize: 72, color: C.text, bold: true, charSpacing: -1,
    });
    s.addText(st.lab, {
      x: x + 0.3, y: statY + 1.0, w: colW - 0.4, h: 0.3,
      fontFace: F.mono, fontSize: 9, color: C.brand, charSpacing: 4, bold: true,
    });
    s.addText(st.sub, {
      x: x + 0.3, y: statY + 1.3, w: colW - 0.4, h: 0.35,
      fontFace: F.serif, fontSize: 12, color: C.mid, italic: true,
    });
  });

  // recall@5 bar chart
  const chartX = MX, chartY = 5.4, chartW = W - MX * 2, chartH = 1.55;
  s.addShape('roundRect', {
    x: chartX, y: chartY, w: chartW, h: chartH,
    fill: { color: C.panel }, line: { color: C.line, width: 0.5 },
    rectRadius: 0.1,
  });
  s.addText('RECALL@5  BY  STRATEGY', {
    x: chartX + 0.3, y: chartY + 0.15, w: 5, h: 0.3,
    fontFace: F.mono, fontSize: 9, color: C.muted, charSpacing: 4, bold: true,
  });
  const bars = [
    { l: 'Keyword only',     v: 0.52, color: C.dim },
    { l: 'Single-shot vector', v: 0.83, color: C.mid },
    { l: 'Agentic (ours)',   v: 0.88, color: C.brand },
  ];
  const trackX = chartX + 2.7;
  const trackW = chartW - 3.5;
  const bY0 = chartY + 0.58;
  const bH = 0.16, bGap = 0.12;
  bars.forEach((b, i) => {
    const y = bY0 + i * (bH + bGap);
    s.addText(b.l, {
      x: chartX + 0.3, y: y - 0.05, w: 2.3, h: 0.28,
      fontFace: F.sans, fontSize: 11, color: C.text, valign: 'middle',
    });
    s.addShape('rect', {
      x: trackX, y, w: trackW, h: bH,
      fill: { color: C.bg }, line: { color: C.line, width: 0.25 },
    });
    s.addShape('rect', {
      x: trackX, y, w: trackW * b.v, h: bH,
      fill: { color: b.color }, line: { type: 'none' },
    });
    s.addText(`${Math.round(b.v * 100)}%`, {
      x: trackX + trackW + 0.1, y: y - 0.05, w: 0.7, h: 0.28,
      fontFace: F.mono, fontSize: 10, color: C.text, valign: 'middle', bold: true,
    });
  });

  pageNum(s, 8, total);
}

// ============================================================
// SLIDE 9 — WHY WE WIN (pull-quote + three pillars)
// ============================================================
function slide9(total) {
  const s = pres.addSlide();
  bg(s);
  softGlow(s, { x: -3, y: 3, size: 10 });
  eyebrow(s, { num: '08', label: 'WHY WE WIN' });

  // Editorial three-word headline
  s.addText([
    { text: 'Craft. ', options: { color: C.text, bold: true } },
    { text: 'Speed. ', options: { color: C.text, bold: true } },
    { text: 'Transparency.', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
  ], {
    x: MX, y: 1.6, w: W - MX * 2, h: 1.1,
    fontFace: F.display, fontSize: 52, charSpacing: -0.4,
  });
  s.addText('Three things we don\'t compromise on.', {
    x: MX, y: 2.65, w: W - MX * 2, h: 0.5,
    fontFace: F.serif, fontSize: 15, color: C.mid, italic: true,
  });

  // large editorial pull-quote
  s.addShape('rect', {
    x: MX, y: 3.5, w: 0.04, h: 1.3,
    fill: { color: C.brand }, line: { type: 'none' },
  });
  s.addText([
    { text: '"The retrieval is ', options: { color: C.text, italic: true, fontFace: F.serif } },
    { text: 'instant', options: { color: C.text, italic: true, fontFace: F.serif, bold: true } },
    { text: ', and every answer shows its work."', options: { color: C.text, italic: true, fontFace: F.serif } },
  ], {
    x: MX + 0.3, y: 3.5, w: W - MX * 2 - 0.5, h: 1.1,
    fontFace: F.serif, fontSize: 22,
    lineSpacingMultiple: 1.25,
  });
  s.addText('— from our internal evaluation, 03/2026', {
    x: MX + 0.3, y: 4.55, w: 6, h: 0.3,
    fontFace: F.mono, fontSize: 9, color: C.muted, charSpacing: 2,
  });

  // Three pillar rows
  const rows = [
    { k: 'CRAFT',     t: 'A pitch-quality product surface.', d: 'Premium typography, aurora backdrops, ⌘K palette, page transitions.' },
    { k: 'SPEED',     t: 'Sub-second from query to token.',  d: '0.30s p50 first-token. Streaming SSE opens the thinking panel instantly.' },
    { k: 'AGENTIC',   t: '+5pp recall over flat RAG.',       d: 'Plan → retrieve → reflect beats single-shot vector search on every benchmark.' },
  ];
  const rowY = 5.15;
  const rowH = 0.55;
  rows.forEach((r, i) => {
    const y = rowY + i * (rowH + 0.1);
    s.addShape('roundRect', {
      x: MX, y, w: W - MX * 2, h: rowH,
      fill: { color: C.panel }, line: { color: C.line, width: 0.5 },
      rectRadius: 0.08,
    });
    s.addShape('rect', {
      x: MX, y, w: 0.05, h: rowH,
      fill: { color: C.brand }, line: { type: 'none' },
    });
    s.addText(r.k, {
      x: MX + 0.25, y, w: 1.6, h: rowH,
      fontFace: F.mono, fontSize: 10, color: C.brand, valign: 'middle',
      charSpacing: 3, bold: true,
    });
    s.addText(r.t, {
      x: MX + 2.0, y, w: 3.8, h: rowH,
      fontFace: F.display, fontSize: 13.5, color: C.text, valign: 'middle',
      bold: true, charSpacing: -0.2,
    });
    s.addText(r.d, {
      x: MX + 5.9, y, w: W - MX * 2 - 6.1, h: rowH,
      fontFace: F.serif, fontSize: 12, color: C.mid, valign: 'middle', italic: true,
      lineSpacingMultiple: 1.25,
    });
  });

  pageNum(s, 9, total);
}

// ============================================================
// SLIDE 10 — THANKS (full-bleed editorial, no "built with")
// ============================================================
function slide10(total) {
  const s = pres.addSlide();
  bg(s);

  // subtle hero image, heavily darkened, bottom half only
  s.addImage({
    path: IMG.abstract,
    x: 0, y: 0, w: W, h: H,
    sizing: { type: 'cover', w: W, h: H },
  });
  s.addShape('rect', {
    x: 0, y: 0, w: W, h: H,
    fill: { color: C.bg, transparency: 20 }, line: { type: 'none' },
  });
  // left column dark blanket for type
  s.addShape('rect', {
    x: 0, y: 0, w: W * 0.58, h: H,
    fill: { color: C.bg, transparency: 10 }, line: { type: 'none' },
  });

  wordmark(s);

  // Editorial kicker
  s.addText('— a note', {
    x: MX, y: 2.2, w: 6, h: 0.35,
    fontFace: F.serif, fontSize: 14, color: C.brand, italic: true,
  });

  // Massive editorial thank-you
  s.addText([
    { text: 'Thank ', options: { color: C.text, bold: true } },
    { text: 'you.', options: { color: C.text, italic: true, fontFace: F.serif, bold: false } },
  ], {
    x: MX, y: 2.55, w: 8, h: 1.6,
    fontFace: F.display, fontSize: 110,
    charSpacing: -1, lineSpacingMultiple: 0.95,
  });

  // sub-statement in serif italic
  s.addText([
    { text: 'Now ', options: { color: C.mid } },
    { text: 'ask your codebase', options: { color: C.text, italic: true, fontFace: F.serif } },
    { text: ' anything.', options: { color: C.brand, bold: true } },
  ], {
    x: MX, y: 4.4, w: W - MX * 2, h: 0.8,
    fontFace: F.sans, fontSize: 26,
    lineSpacingMultiple: 1.2,
  });

  // hairline
  s.addShape('line', {
    x: MX, y: 5.8, w: W - MX * 2, h: 0,
    line: { color: C.line, width: 0.5 },
  });

  // Questions welcome — no Built With / Demo columns, per request
  s.addText('QUESTIONS WELCOME', {
    x: MX, y: 6.0, w: 6, h: 0.3,
    fontFace: F.mono, fontSize: 10, color: C.muted, charSpacing: 4, bold: true,
  });
  s.addText([
    { text: 'We\'ll be ', options: { color: C.text } },
    { text: 'here', options: { color: C.text, italic: true, fontFace: F.serif } },
    { text: ' for the rest of the evening.', options: { color: C.text } },
  ], {
    x: MX, y: 6.35, w: W - MX * 2, h: 0.45,
    fontFace: F.sans, fontSize: 16,
  });

  pageNum(s, 10, total);
}

// ---------- BUILD ----------
const total = 10;
slide1(total);
slide2(total);
slide3(total);
slide4(total);
slide5(total);
slide6(total);
slide7(total);
slide8(total);
slide9(total);
slide10(total);

const outPath = '/Users/rachit/Documents/1st prize/CodebaseLens_Pitch.pptx';
pres.writeFile({ fileName: outPath }).then((f) => {
  console.log('Wrote:', f);
});
