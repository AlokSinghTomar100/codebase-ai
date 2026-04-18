import { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';

// Initialise once. `securityLevel: 'loose'` lets us render without iframing;
// content is generated server-side by our own LLM prompt, not user-supplied HTML.
let initialized = false;
function ensureInit() {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: 'dark',
    securityLevel: 'loose',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    themeVariables: {
      background: '#0f1216',
      primaryColor: '#1a1f27',
      primaryTextColor: '#e5e7eb',
      primaryBorderColor: '#3b4252',
      lineColor: '#6b7280',
      secondaryColor: '#252c36',
      tertiaryColor: '#1a1f27',
    },
  });
  initialized = true;
}

let idCounter = 0;

export default function MermaidBlock({ code }: { code: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [svg, setSvg] = useState<string>('');

  useEffect(() => {
    ensureInit();
    const id = `mermaid-${++idCounter}`;
    let cancelled = false;
    mermaid
      .render(id, code)
      .then(({ svg }) => {
        if (!cancelled) {
          setSvg(svg);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Mermaid failed to render');
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (error) {
    return (
      <div className="my-3 rounded-md border border-red-900/50 bg-red-950/30 text-red-300 text-xs p-3">
        <div className="font-semibold mb-1">Diagram render error</div>
        <div className="mb-2">{error}</div>
        <pre className="whitespace-pre-wrap text-[10px] text-red-400/80 overflow-auto max-h-48">{code}</pre>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className="my-3 rounded-md border border-border bg-[#0f1216] p-3 overflow-auto flex justify-center"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
