import type { Variants, Transition } from 'framer-motion';
import { useReducedMotion } from 'framer-motion';

export const EASE_SMOOTH: Transition['ease'] = [0.22, 1, 0.36, 1];

export const fadeUp: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE_SMOOTH } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.25, ease: EASE_SMOOTH } },
};

export const fadeIn: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.35 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

export const pop: Variants = {
  initial: { opacity: 0, scale: 0.96 },
  animate: {
    opacity: 1,
    scale: 1,
    transition: { type: 'spring', stiffness: 320, damping: 24 },
  },
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
};

export const stagger = (delay = 0.06): Variants => ({
  animate: { transition: { staggerChildren: delay } },
});

export const viewportFadeUp = {
  initial: 'initial' as const,
  whileInView: 'animate' as const,
  viewport: { once: true, margin: '-80px' },
  variants: fadeUp,
};

// Hook: returns motion props or reduced-motion-safe equivalents.
export function useSafeMotion<T extends Variants>(variants: T): T | undefined {
  const reduced = useReducedMotion();
  if (reduced) return undefined;
  return variants;
}
