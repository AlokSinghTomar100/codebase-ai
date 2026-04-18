import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Copy, Check } from 'lucide-react';
import type { QuerySource } from '../lib/api';
import SourceList from './SourceList';
import MermaidBlock from './MermaidBlock';
import ThinkingPanel, { type ThinkingStep } from './ThinkingPanel';
import { BrandMark } from './ui/BrandMark';
import { IconButton } from './ui/IconButton';

export interface ChatMessageData {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: QuerySource[];
  model?: string;
  durationMs?: number;
  error?: boolean;
  thinking?: ThinkingStep[];
  mode?: 'single' | 'agentic';
}

export default function ChatMessage({
  msg,
  streaming = false,
}: {
  msg: ChatMessageData;
  streaming?: boolean;
}) {
  const isUser = msg.role === 'user';
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  }

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="group relative max-w-[72%] rounded-2xl rounded-tr-md bg-surface-3 border border-line border-l-2 border-l-brand/60 px-4 py-2.5">
          <div className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-text">
            {msg.content}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group relative rounded-xl px-4 py-3 -mx-1 transition-colors duration-fast hover:bg-bg-elevated/40">
      {/* Header row */}
      <div className="flex items-center gap-2 mb-2 text-[11px] font-mono text-text-dim tracking-wide">
        <BrandMark className="w-3 h-3 text-brand" />
        {msg.model ? (
          <span className="uppercase tracking-widest">{msg.model}</span>
        ) : (
          <span className="uppercase tracking-widest">assistant</span>
        )}
        {msg.durationMs !== undefined && (
          <>
            <span className="text-text-dim/40">·</span>
            <span>{(msg.durationMs / 1000).toFixed(2)}s</span>
          </>
        )}
        {msg.sources && msg.sources.length > 0 && (
          <>
            <span className="text-text-dim/40">·</span>
            <span>{msg.sources.length} sources</span>
          </>
        )}
      </div>

      {msg.mode === 'agentic' && (
        <ThinkingPanel steps={msg.thinking ?? []} active={streaming && !msg.content} />
      )}

      <div
        className={
          msg.error
            ? 'rounded-md border border-red-900/50 bg-red-950/30 text-red-200 px-3 py-2 text-sm'
            : 'prose-chat text-[14.5px] leading-relaxed text-text'
        }
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            code({ className, children, ...props }) {
              const inline = !(className && /language-/.test(className));
              const match = /language-(\w+)/.exec(className ?? '');
              if (inline || !match) {
                return (
                  <code className={className} {...props}>
                    {children}
                  </code>
                );
              }
              if (match[1] === 'mermaid') {
                if (streaming) {
                  return (
                    <div className="my-3 text-xs text-text-muted italic font-serif">
                      Rendering diagram…
                    </div>
                  );
                }
                return <MermaidBlock code={String(children).replace(/\n$/, '')} />;
              }
              return (
                <SyntaxHighlighter
                  language={match[1]}
                  style={oneDark as never}
                  PreTag="div"
                  customStyle={{
                    margin: 0,
                    borderRadius: 8,
                    fontSize: 12,
                    padding: 12,
                    background: '#0f1216',
                  }}
                >
                  {String(children).replace(/\n$/, '')}
                </SyntaxHighlighter>
              );
            },
          }}
        >
          {msg.content}
        </ReactMarkdown>
        {streaming && (
          <span
            aria-hidden
            className="inline-block align-[-2px] ml-0.5 w-[2px] h-[1.1em] bg-brand animate-caret-blink"
          />
        )}
      </div>

      {msg.sources && msg.sources.length > 0 && <SourceList sources={msg.sources} />}

      {/* Hover action row */}
      {!streaming && msg.content && !msg.error && (
        <div className="mt-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-fast">
          <IconButton size="sm" label={copied ? 'Copied' : 'Copy message'} onClick={handleCopy}>
            {copied ? <Check className="text-emerald-400" /> : <Copy />}
          </IconButton>
        </div>
      )}
    </div>
  );
}
