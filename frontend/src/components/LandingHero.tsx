import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ArrowRight, Sparkles, Play } from 'lucide-react';

const ROTATING = ['agents.', 'engineers.', 'teams.', 'machines.'];

export default function LandingHero() {
  const reduced = useReducedMotion();
  const [wordIdx, setWordIdx] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => {
      setWordIdx((i) => (i + 1) % ROTATING.length);
    }, 2400);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <section className="relative overflow-hidden">
      {/* Backdrop — dot grid + layered brand radials */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-[-80px] left-1/2 -translate-x-1/2 w-[1100px] h-[520px] bg-brand/10 blur-[140px] rounded-full" />
        <div className="absolute top-[120px] left-[8%] w-[320px] h-[320px] bg-brand/8 blur-[110px] rounded-full" />
        <div className="absolute top-[180px] right-[8%] w-[260px] h-[260px] bg-violet-500/5 blur-[90px] rounded-full" />
        <div
          className="absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            maskImage:
              'radial-gradient(ellipse at 50% 40%, black 40%, transparent 85%)',
            WebkitMaskImage:
              'radial-gradient(ellipse at 50% 40%, black 40%, transparent 85%)',
          }}
        />
        {/* subtle drifting orb */}
        {!reduced && (
          <motion.div
            aria-hidden
            className="absolute top-[30%] left-1/2 -translate-x-1/2 w-[6px] h-[6px] rounded-full bg-brand/60 shadow-[0_0_24px_6px_rgba(255,85,67,0.5)]"
            animate={{ y: [0, -14, 0], opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </div>

      <div className="relative max-w-6xl mx-auto px-6 pt-20 pb-24 text-center">
        {/* eyebrow pill */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border-subtle bg-bg-elevated/60 backdrop-blur text-[12px] font-mono tracking-widest uppercase text-text-muted"
        >
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400/70 animate-ping" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </span>
          <Sparkles className="w-3 h-3 text-brand" />
          Agentic retrieval · live
        </motion.div>

        <motion.h1
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.05 }}
          className="mt-6 font-display text-[44px] sm:text-[56px] md:text-[76px] lg:text-[86px] leading-[0.98] font-medium text-text whitespace-normal"
          style={{ letterSpacing: '-0.045em' }}
        >
          <span className="block">
            Code{' '}
            <span className="font-serif italic font-normal text-text/95">
              understanding
            </span>{' '}
            for
          </span>
          <span className="block">
            <HighlightWord>humans</HighlightWord>{' '}
            <span className="font-serif italic font-normal text-text/90">and</span>{' '}
            <RotatingWord index={wordIdx} words={ROTATING} reduced={!!reduced} />
          </span>
        </motion.h1>

        <motion.p
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-7 text-[17px] md:text-[19px] text-text-muted max-w-2xl mx-auto leading-relaxed"
        >
          Codebase Lens empowers humans and AI coding agents with the{' '}
          <span className="text-text">context</span> to understand and evolve the
          world's largest, most complex codebases.
        </motion.p>

        <motion.div
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.32 }}
          className="mt-10 flex flex-wrap items-center justify-center gap-3"
        >
          <Link
            to="/projects"
            className="btn-shine group relative inline-flex items-center gap-2 px-6 py-3 rounded-md bg-white text-bg-deep text-[15px] font-semibold shadow-xl overflow-hidden transition-all hover:shadow-[0_12px_40px_-8px_rgba(255,255,255,0.25)] hover:-translate-y-0.5"
          >
            <span className="relative z-10">Start Chat</span>
            <ArrowRight className="relative z-10 w-4 h-4 transition-transform duration-base group-hover:translate-x-0.5" />
            <span className="absolute inset-0 bg-gradient-to-r from-white via-[#f6f6f7] to-white opacity-0 group-hover:opacity-100 transition-opacity" />
          </Link>

          <Link
            to="/new"
            className="group inline-flex items-center gap-2 px-6 py-3 rounded-md border border-border bg-bg-elevated/40 backdrop-blur text-text text-[15px] font-medium hover:border-brand/50 hover:text-brand transition-all"
          >
            <Play className="w-3.5 h-3.5" />
            Ingest a codebase
            <ArrowRight className="w-4 h-4 opacity-0 -ml-2 transition-all duration-base group-hover:opacity-100 group-hover:ml-0" />
          </Link>
        </motion.div>

        {/* trust row */}
        <motion.div
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-14 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[12px] font-mono text-text-dim tracking-widest uppercase"
        >
          <Stat value="10k+" label="repos indexed" />
          <Separator />
          <Stat value="88%" label="agentic recall@5" />
          <Separator />
          <Stat value="0.30s" label="median answer" />
        </motion.div>
      </div>
    </section>
  );
}

function RotatingWord({
  index,
  words,
  reduced,
}: {
  index: number;
  words: string[];
  reduced: boolean;
}) {
  if (reduced) {
    return <span className="text-brand">{words[0]}</span>;
  }
  return (
    <span
      className="inline-block relative align-baseline"
      style={{ perspective: 800 }}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={words[index]}
          initial={{ rotateX: -85, opacity: 0, y: 12 }}
          animate={{ rotateX: 0, opacity: 1, y: 0 }}
          exit={{ rotateX: 85, opacity: 0, y: -12 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block text-brand"
          style={{ transformStyle: 'preserve-3d', transformOrigin: '50% 100%' }}
        >
          {words[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function HighlightWord({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative inline-block">
      <span className="relative z-10">{children}</span>
      <motion.span
        aria-hidden
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.9, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: 'left' }}
        className="absolute left-0 right-0 bottom-[8%] h-[0.25em] bg-brand/25 rounded-sm -z-0"
      />
    </span>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-text text-[13px] font-semibold tracking-normal font-sans">
        {value}
      </span>
      <span>{label}</span>
    </div>
  );
}

function Separator() {
  return <span className="text-text-dim/40">·</span>;
}
