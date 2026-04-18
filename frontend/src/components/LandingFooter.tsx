import { ArrowUpRight } from 'lucide-react';
import { BrandMark } from './ui/BrandMark';

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M12 0a12 12 0 00-3.79 23.4c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.38-1.33-1.75-1.33-1.75-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.49.99.11-.77.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 016 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.93.43.37.82 1.1.82 2.22v3.29c0 .32.22.7.82.58A12 12 0 0012 0z" />
    </svg>
  );
}
function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}
function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.61 0 4.27 2.38 4.27 5.47v6.27zM5.34 7.43a2.06 2.06 0 110-4.12 2.06 2.06 0 010 4.12zm1.78 13.02H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}
function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M23.5 6.2a3 3 0 00-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 00.5 6.2 31 31 0 000 12a31 31 0 00.5 5.8 3 3 0 002.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 002.1-2.1 31 31 0 00.5-5.8 31 31 0 00-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
    </svg>
  );
}

const COLUMNS = [
  {
    title: 'Platform',
    links: [
      'Deep Search',
      'Code Search',
      'MCP server',
      'Batch Changes',
      'Search public code',
      'Pricing',
    ],
  },
  {
    title: 'Resources',
    links: [
      'Documentation',
      'Resource library',
      'Blog',
      'Changelog',
      'Case studies',
      'Community',
      'Security portal',
    ],
  },
  {
    title: 'Company',
    links: ['About', 'Careers', 'Contact', 'Handbook', 'Brand Guide'],
  },
];

const SOCIALS = [
  { Icon: GithubIcon, label: 'GitHub' },
  { Icon: XIcon, label: 'X' },
  { Icon: LinkedinIcon, label: 'LinkedIn' },
  { Icon: YoutubeIcon, label: 'YouTube' },
];

export default function LandingFooter() {
  return (
    <footer className="relative border-t border-border-subtle bg-bg-deep overflow-hidden">
      {/* subtle backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[300px] bg-brand/6 blur-[120px] rounded-full" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />
      </div>

      <div className="relative max-w-7xl mx-auto px-6 py-20">
        {/* top oversized wordmark */}
        <div
          className="font-display font-medium tracking-tight text-text/[0.04] select-none pointer-events-none -mb-6 text-[96px] md:text-[180px] leading-[0.85]"
          style={{ letterSpacing: '-0.05em' }}
          aria-hidden
        >
          codebase<span className="font-serif italic font-normal">lens.</span>
        </div>

        <div className="relative grid grid-cols-1 md:grid-cols-4 gap-12 pb-14 border-b border-border-subtle">
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <BrandMark className="w-5 h-5 text-brand" />
              <span className="font-semibold text-[17px]">Codebase Lens</span>
            </div>
            <div className="text-[13px] text-text-dim font-mono leading-relaxed">
              Code understanding for humans and agents.
            </div>

            <div className="mt-6 inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-emerald-500/25 bg-emerald-500/8 text-[11px] font-mono tracking-widest uppercase text-emerald-400">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400/70 animate-ping" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              All systems operational
            </div>

            <div className="mt-6 flex items-center gap-2">
              {SOCIALS.map(({ Icon, label }) => (
                <a
                  key={label}
                  href="#"
                  aria-label={label}
                  className="inline-flex w-9 h-9 items-center justify-center rounded-md border border-border-subtle bg-bg-elevated/40 text-text-dim hover:text-brand hover:border-brand/40 hover:bg-brand/5 transition-colors"
                >
                  <Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <div className="text-[11px] uppercase tracking-widest font-mono text-text-dim mb-4">
                {col.title}
              </div>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link}>
                    <a
                      href="#"
                      className="group inline-flex items-center gap-1 text-[14.5px] text-text-muted hover:text-text transition-colors"
                    >
                      <span className="relative">
                        {link}
                        <span className="absolute left-0 right-0 -bottom-0.5 h-[1px] bg-brand scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-base" />
                      </span>
                      <ArrowUpRight className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-60 group-hover:translate-x-0 transition-all" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="relative pt-6 text-[12px] text-text-dim flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="font-mono">
            © {new Date().getFullYear()} Codebase Lens. Built with{' '}
            <span className="text-brand">◆</span> for engineers.
          </div>
          <div className="flex items-center gap-6">
            {['Privacy', 'Terms', 'Security'].map((l) => (
              <a
                key={l}
                href="#"
                className="relative hover:text-text transition-colors group"
              >
                {l}
                <span className="absolute left-0 right-0 -bottom-0.5 h-[1px] bg-brand scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-base" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
