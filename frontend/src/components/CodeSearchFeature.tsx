import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';

function useCountUp(target: number, duration = 1400) {
  const [val, setVal] = useState(0);
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reduced) {
      setVal(target);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let started = false;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && !started) {
            started = true;
            const t0 = performance.now();
            const tick = (t: number) => {
              const p = Math.min(1, (t - t0) / duration);
              const eased = 1 - Math.pow(1 - p, 3);
              setVal(target * eased);
              if (p < 1) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [target, duration, reduced]);
  return { val, ref };
}

export default function CodeSearchFeature() {
  const count = useCountUp(10);
  const seconds = useCountUp(0.3);
  return (
    <section className="py-24 border-t border-border-subtle">
      <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
        <div>
          <div className="text-[13px] text-text-dim mb-4 font-mono tracking-wide">
            Code Search
          </div>
          <h2 className="text-4xl md:text-5xl font-semibold tracking-tight leading-[1.1]">
            Search for code in massive, sprawling codebases.{' '}
            <span className="text-text-muted">
              Fast, comprehensive, exhaustive. Find exactly what you need.
            </span>
          </h2>
          <div className="mt-8">
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-bg-elevated border border-border text-text text-[14px] font-medium hover:border-brand/50 hover:text-brand transition"
            >
              Explore Code Search
            </Link>
          </div>
        </div>

        <div className="relative rounded-xl border border-border bg-bg-deep shadow-2xl shadow-black/50 overflow-hidden">
          <div className="h-9 border-b border-border-subtle flex items-center px-3 gap-2 bg-bg-panel/40">
            <div className="flex items-center gap-1.5 text-text-dim">
              <span className="w-4 h-4 inline-flex items-center justify-center">≡</span>
              <span className="text-brand text-sm">✦</span>
            </div>
            <div className="flex-1 flex items-center gap-2 text-[12px]">
              <span className="text-text-dim">context:</span>
              <span className="text-text">global</span>
              <span className="px-2 py-0.5 rounded bg-bg-elevated text-text text-[11px] font-mono border border-border-subtle">
                middleware
              </span>
            </div>
            <div className="text-text-dim text-[11px] flex items-center gap-2">
              <span>×</span>
              <span>Aa</span>
              <span>[]</span>
            </div>
          </div>

          <div className="grid grid-cols-[180px_1fr] text-[12px]">
            <div className="border-r border-border-subtle p-3 space-y-3 bg-bg-panel/20">
              <div>
                <div className="text-text-dim mb-2 text-[11px]">Filter results</div>
                <div className="text-text-muted font-medium mb-1.5">By type</div>
                <ul className="space-y-1">
                  {[
                    { label: 'Code', n: '1000+' },
                    { label: 'Repositories', n: '' },
                    { label: 'Paths', n: '50+' },
                    { label: 'Symbols', n: '' },
                    { label: 'Commits', n: '' },
                    { label: 'Diffs', n: '' },
                  ].map((f) => (
                    <li key={f.label} className="flex items-center justify-between text-text-muted">
                      <span>{f.label}</span>
                      {f.n && <span className="text-text-dim text-[10px]">{f.n}</span>}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-text-muted font-medium mb-1.5">By repository</div>
                <ul className="space-y-1 text-text-muted">
                  {['moby/moby', 'django/django', 'codebase-lens'].map((r) => (
                    <li key={r} className="truncate">{r}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-3 space-y-3 font-mono">
              <div className="flex items-center gap-2 text-[11px] text-text-dim">
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-border text-[9px]">i</span>
                <span ref={count.ref}>
                  {count.val.toFixed(1)}k+ results in{' '}
                  <span ref={seconds.ref}>{seconds.val.toFixed(2)}</span>s
                </span>
                <span className="ml-auto text-text-dim">Display</span>
              </div>

              <div className="rounded border border-border-subtle bg-bg-panel/30 p-2.5">
                <div className="text-[11px] text-text-dim mb-1.5">
                  moby/moby · daemon/server/<span className="bg-brand/30 text-text">middleware</span>/<span className="bg-brand/30 text-text">middleware</span>.go
                </div>
                <pre className="text-[11px] text-text-muted leading-relaxed overflow-hidden">
                  <span className="text-text-dim">7 </span>
                  <span className="bg-brand/30 text-text">middleware</span> is an interface to allow functions as Docker API filters.
                  {'\n'}
                  <span className="text-text-dim">8 </span>
                  Any struct that has the signature can be registered as a <span className="bg-brand/30 text-text">middleware</span>.
                  {'\n'}
                  <span className="text-text-dim">10</span> type <span className="bg-brand/30 text-text">middleware</span> interface {'{'}
                  {'\n'}
                  <span className="text-text-dim">11</span>   WrapHandler(func(ctx context.Context, w http.ResponseWriter)
                  {'\n'}
                  <span className="text-text-dim">1 </span> package <span className="bg-brand/30 text-text">middleware</span>
                </pre>
              </div>

              <div className="rounded border border-border-subtle bg-bg-panel/30 p-2.5">
                <div className="text-[11px] text-text-dim mb-1.5">
                  moby/moby · vendor/github.com/aws/<span className="bg-brand/30 text-text">middleware</span>.go
                </div>
                <pre className="text-[11px] text-text-muted leading-relaxed overflow-hidden">
                  <span className="text-text-dim">20</span>   <span className="bg-brand/30 text-text">middleware</span> provides the interface to handlers in a chain.
                  {'\n'}
                  <span className="text-text-dim">31</span> type <span className="bg-brand/30 text-text">middleware</span> interface {'{'}
                  {'\n'}
                  <span className="text-text-dim">32</span>   ID() provides a unique identifier for the <span className="bg-brand/30 text-text">middleware</span>
                  {'\n'}
                  <span className="text-text-dim">33</span>   ID() string
                </pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
