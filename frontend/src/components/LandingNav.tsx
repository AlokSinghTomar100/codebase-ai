import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { BrandMark } from './ui/BrandMark';
import { Kbd } from './ui/Kbd';

export default function LandingNav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      {/* Announcement bar */}
      <div className="relative w-full border-b border-brand/15 bg-gradient-to-b from-brand/10 via-brand/4 to-transparent">
        <a
          href="#"
          className="group flex items-center justify-center gap-2 py-2 text-[13px] text-text-muted hover:text-text transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[4px] bg-brand/15 text-brand text-[10px] font-mono tracking-widest uppercase">
            New
          </span>
          Agentic retrieval beats single-shot by +5pp on recall@5
          <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
        </a>
      </div>

      <header
        className={
          'sticky top-0 z-40 transition-colors duration-base ' +
          (scrolled
            ? 'bg-bg-deep/85 backdrop-blur-xl border-b border-border-subtle shadow-soft'
            : 'bg-bg-deep/60 backdrop-blur-md border-b border-transparent')
        }
      >
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="group flex items-center gap-2.5">
            <BrandMark className="w-5 h-5 text-brand transition-transform duration-base group-hover:rotate-45" />
            <span className="font-semibold text-[17px] tracking-tight">
              Codebase Lens
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 text-[14px] text-text-muted">
            {[
              { label: 'Platform', href: '#platform' },
              { label: 'Resources', href: '#resources' },
              { label: 'Pricing', href: '#pricing' },
            ].map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="relative px-3 py-1.5 rounded-md hover:text-text transition-colors group"
              >
                {link.label}
                <span className="absolute left-3 right-3 -bottom-0.5 h-[1px] bg-brand scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-base" />
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new KeyboardEvent('keydown', { key: 'k', metaKey: true })
                )
              }
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 h-9 rounded-md border border-border-subtle bg-bg-elevated/60 text-text-muted hover:text-text hover:border-brand/40 text-[12px] transition-colors"
              title="Open command palette"
            >
              <span className="font-mono">Search</span>
              <span className="inline-flex gap-0.5">
                <Kbd>⌘</Kbd>
                <Kbd>K</Kbd>
              </span>
            </button>
            <Link
              to="/projects"
              className="btn-shine group relative inline-flex items-center gap-1.5 px-4 h-9 rounded-md bg-brand text-white text-sm font-medium overflow-hidden transition-all hover:bg-brand-hover hover:shadow-glow"
            >
              <span className="relative z-10">Start Chat</span>
              <ArrowUpRight className="relative z-10 w-3.5 h-3.5 transition-transform duration-base group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}
