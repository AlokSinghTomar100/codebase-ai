import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import type { QuerySource } from '../lib/api';
import SourceList from './SourceList';

export interface ChatMessageData {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: QuerySource[];
  model?: string;
  durationMs?: number;
  error?: boolean;
}

export default function ChatMessage({ msg, streaming = false }: { msg: ChatMessageData; streaming?: boolean }) {
  const isUser = msg.role === 'user';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 ${
          isUser
            ? 'bg-accent/15 border border-accent/30 text-text'
            : msg.error
            ? 'bg-red-950/30 border border-red-900/50 text-red-200'
            : 'bg-bg-elevated border border-border text-text'
        }`}
      >
        {isUser ? (
          <div className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</div>
        ) : (
          <>
            <div className="prose-chat text-sm">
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
                {msg.content + (streaming ? '▍' : '')}
              </ReactMarkdown>
            </div>

            {msg.sources && msg.sources.length > 0 && <SourceList sources={msg.sources} />}

            {!streaming && (msg.model || msg.durationMs !== undefined) && (
              <div className="mt-2 pt-2 border-t border-border-subtle text-[10px] text-text-dim flex gap-3">
                {msg.model && <span>{msg.model}</span>}
                {msg.durationMs !== undefined && <span>{(msg.durationMs / 1000).toFixed(2)}s</span>}
                {msg.sources && <span>{msg.sources.length} sources</span>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
