import { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';

export default function HeroMockup() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const rotateX = useTransform(scrollYProgress, [0, 0.4, 1], [8, 0, -2]);
  const y = useTransform(scrollYProgress, [0, 0.4, 1], [24, 0, -12]);

  return (
    <div ref={ref} className="relative max-w-6xl mx-auto px-6 pb-24" style={{ perspective: 1400 }}>
      <div
        className="absolute inset-0 opacity-60 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#2a2f38 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      />

      <motion.div
        style={reduced ? undefined : { rotateX, y, transformStyle: 'preserve-3d' }}
        className="relative rounded-2xl border border-border bg-bg-deep/90 shadow-2xl shadow-black/60 overflow-hidden"
      >
        <div className="h-12 border-b border-border-subtle flex items-center px-4 gap-3">
          <button className="text-text-dim hover:text-text transition" aria-label="Toggle sidebar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <line x1="9" y1="4" x2="9" y2="20" />
            </svg>
          </button>
          <button className="text-text-dim hover:text-text transition" aria-label="New chat">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <div className="flex-1 text-center text-sm text-text-muted">
            OAuth for GitLab in Codebase Lens
          </div>
          <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border-subtle text-text-muted text-xs hover:text-text hover:border-border transition">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3v12M7 8l5-5 5 5M5 15v4a2 2 0 002 2h10a2 2 0 002-2v-4" />
            </svg>
            Share
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 p-8">
          <div>
            <div className="flex items-start gap-3 mb-5">
              <span className="inline-flex items-center justify-center w-5 h-5 mt-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-[11px] shrink-0">✓</span>
              <span className="text-[15px] text-text-muted leading-relaxed">
                How do we implement OAuth for GitLab?
              </span>
            </div>

            <div className="text-[13px] text-text-dim mb-6 flex items-center gap-2">
              Show steps <span className="text-text-muted">4</span> <span className="text-text-dim">›</span>
            </div>

            <div className="rounded-xl border border-border-subtle bg-bg-panel/30 p-5">
              <div className="text-[13px] text-text-dim mb-2">Answer</div>
              <div className="text-xl font-semibold mb-4 text-text">
                OAuth for GitLab Implementation
              </div>
              <div className="text-[14px] text-text-muted leading-relaxed">
                Codebase Lens implements GitLab OAuth through a provider pattern with{' '}
                <code className="px-1.5 py-0.5 rounded bg-bg-deep text-text font-mono text-[13px] border border-border-subtle">
                  GitLabAuthProvider
                </code>{' '}
                that requires:
              </div>
              <ul className="mt-4 text-[14px] text-text-muted space-y-2 pl-4">
                <li className="flex gap-2">
                  <span>•</span>
                  <span>
                    <code className="font-mono text-[13px] text-text">clientID</code>{' '}
                    and{' '}
                    <code className="font-mono text-[13px] text-text">clientSecret</code>
                  </span>
                </li>
                <li className="flex gap-2">
                  <span>•</span>
                  <span>
                    <code className="font-mono text-[13px] text-text">url</code>{' '}
                    <span className="text-text-dim">(defaults to gitlab.com)</span>
                  </span>
                </li>
                <li className="flex gap-2">
                  <span>•</span>
                  <code className="font-mono text-[13px] text-text">allowSignup</code>
                </li>
                <li className="flex gap-2">
                  <span>•</span>
                  <code className="font-mono text-[13px] text-text">allowGroups</code>
                </li>
              </ul>
            </div>
          </div>

          <div className="space-y-4">
            {[
              { file: 'user.go', path: 'internal/extsvc/gitlab/user.go' },
              { file: 'config.go', path: 'cmd/frontend/internal/auth/gitlaboauth/config.go' },
            ].map((f) => (
              <div
                key={f.file}
                className="rounded-xl border border-border-subtle bg-bg-panel/30 px-5 py-4 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="text-text-dim text-lg leading-none mt-0.5">∞</span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium text-text">{f.file}</div>
                    <div className="text-[12px] text-text-dim truncate font-mono">{f.path}</div>
                  </div>
                </div>
                <div className="text-[12px] text-text-dim shrink-0 flex items-center gap-1.5">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 0a12 12 0 00-3.79 23.4c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.38-1.33-1.75-1.33-1.75-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49.99.11-.77.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 016 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.93.43.37.82 1.1.82 2.22v3.29c0 .32.22.7.82.58A12 12 0 0012 0z" />
                  </svg>
                  <span>codebase-lens</span>
                </div>
              </div>
            ))}

            <div className="relative mt-6">
              <div className="rounded-xl border border-border bg-bg-elevated/90 backdrop-blur-sm p-5 shadow-xl shadow-black/40">
                <div className="text-[14px] text-text-muted leading-relaxed mb-4">
                  Use{' '}
                  <code className="font-mono text-[13px] text-text">GetOAuthContext</code>{' '}
                  to implement a similar function for GitHub OAuth
                </div>

                <div className="space-y-2.5">
                  {[
                    { tool: 'sg_keyword_search', arg: '"GetOAuthContext"' },
                    { tool: 'sg_go_to_definition', arg: 'GetOAuthContext()' },
                    { tool: 'sg_find_references', arg: 'GetOAuthContext()' },
                  ].map((step) => (
                    <div
                      key={step.tool}
                      className="inline-flex items-center gap-2 rounded-full bg-bg-deep border border-border-subtle px-3.5 py-1.5 text-[13px]"
                    >
                      <span className="text-brand text-sm">✦</span>
                      <span className="text-text-muted font-mono">{step.tool}:</span>
                      <span className="text-text font-mono">{step.arg}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 text-[13px] text-text-muted leading-relaxed">
                  OK, I understand how{' '}
                  <code className="font-mono text-[13px] text-text">GetOAuthContext()</code>{' '}
                  is structured and how it's being used. Let's use this to implement a similar function but for GitHub OAuth.
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      <div className="text-center mt-16 text-[13px] tracking-[0.2em] text-text-dim uppercase">
        Trusted by world-class engineering teams
      </div>
    </div>
  );
}
