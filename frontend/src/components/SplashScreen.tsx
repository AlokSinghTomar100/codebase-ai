import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BrandMark } from './ui/BrandMark';

/**
 * Minimal premium loading screen. Shows on every page load / refresh.
 * Auto-dismisses after ~1.4s with a smooth blur-fade out.
 */
export default function SplashScreen() {
  const skip =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('nosplash') === '1';
  const [visible, setVisible] = useState(!skip);

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => setVisible(false), 1400);
    return () => clearTimeout(t);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="splash"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            filter: 'blur(8px)',
            transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
          }}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-bg-deep"
        >
          {/* single soft brand radial — very restrained */}
          <div
            aria-hidden
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] rounded-full pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(255,85,67,0.12), rgba(255,85,67,0) 65%)',
              filter: 'blur(60px)',
            }}
          />

          <div className="relative flex flex-col items-center">
            {/* Brand mark — clean, centered, with a single pulse ring */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="relative mb-7"
            >
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full border border-brand/25"
                animate={{ scale: [1, 1.6, 1], opacity: [0.55, 0, 0.55] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
              />
              <div className="relative w-12 h-12 flex items-center justify-center">
                <BrandMark className="w-10 h-10 text-brand drop-shadow-[0_0_18px_rgba(255,85,67,0.4)]" />
              </div>
            </motion.div>

            {/* Wordmark */}
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="font-display text-[17px] font-medium tracking-tight text-text"
            >
              Codebase{' '}
              <span className="font-serif italic font-normal text-text/80">
                Lens
              </span>
            </motion.div>

            {/* Minimal tagline */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="mt-2 text-[10px] font-mono tracking-[0.35em] uppercase text-text-dim"
            >
              loading
            </motion.div>

            {/* Thin progress line */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.35 }}
              className="mt-6 h-px w-32 bg-border-subtle overflow-hidden relative"
            >
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '120%' }}
                transition={{
                  duration: 1.1,
                  ease: [0.22, 1, 0.36, 1],
                  delay: 0.35,
                }}
                className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-brand to-transparent"
              />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
