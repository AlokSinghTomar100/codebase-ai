import { useState } from 'react';
import type { QuerySource } from '../lib/api';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';

const LANG_MAP: Record<string, string> = {
  typescript: 'typescript',
  javascript: 'javascript',
  python: 'python',
  ruby: 'ruby',
  go: 'go',
  java: 'java',
  markdown: 'markdown',
};

export default function SourceList({ sources }: { sources: QuerySource[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="mt-3 pt-3 border-t border-border-subtle">
      <div className="text-[10px] uppercase tracking-wide text-text-muted mb-2">
        Sources ({sources.length})
      </div>
      <div className="space-y-1.5">
        {sources.map((s, i) => {
          const open = expanded === s.chunkId;
          return (
            <div key={s.chunkId} className="rounded-md border border-border-subtle bg-bg-panel">
              <button
                onClick={() => setExpanded(open ? null : s.chunkId)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-bg-elevated/50 transition"
              >
                <span className="text-[10px] font-mono text-text-dim w-6">[{i + 1}]</span>
                <span className="text-xs font-mono text-accent truncate flex-1">
                  {s.filePath}
                  <span className="text-text-dim">
                    :L{s.startLine}-L{s.endLine}
                  </span>
                </span>
                {s.chunkName && (
                  <span className="text-[10px] text-text-muted font-mono truncate max-w-[30%]">
                    {s.chunkName}
                  </span>
                )}
                <span className="text-[10px] text-text-dim tabular-nums">
                  {s.score.toFixed(3)}
                </span>
                <span className="text-text-dim text-xs">{open ? '▾' : '▸'}</span>
              </button>
              {open && (
                <div className="border-t border-border-subtle overflow-hidden">
                  <SyntaxHighlighter
                    language={LANG_MAP[s.language] ?? 'text'}
                    style={oneDark as never}
                    customStyle={{
                      margin: 0,
                      fontSize: 11,
                      padding: 12,
                      background: '#0a0c0f',
                      maxHeight: 300,
                    }}
                  >
                    {s.snippet}
                  </SyntaxHighlighter>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
