/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: { DEFAULT: '#0b0d10', elevated: '#12151a', panel: '#161a21', deep: '#07080a' },
        surface: {
          0: '#07080a',
          1: '#0b0d10',
          2: '#12151a',
          3: '#161a21',
          4: '#1b2029',
        },
        border: { DEFAULT: '#222831', subtle: '#1a1e25' },
        line: { DEFAULT: '#1f242c', strong: '#2a313b' },
        accent: { DEFAULT: '#6aa6ff', muted: '#3b5a8a' },
        brand: {
          DEFAULT: '#ff5543',
          hover: '#ff6a5a',
          muted: '#b33a2e',
          50: '#fff1ef',
          100: '#ffdcd6',
          200: '#ffb4a8',
          300: '#ff8a7a',
          400: '#ff6a5a',
          500: '#ff5543',
        },
        text: { DEFAULT: '#e6e9ef', muted: '#8a92a1', dim: '#5b6270' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque"', '"Space Grotesk"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['"Instrument Serif"', 'ui-serif', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '14px',
        xl: '20px',
        '2xl': '28px',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(0,0,0,0.3), 0 8px 24px -12px rgba(0,0,0,0.4)',
        glow: '0 0 0 1px rgba(255,85,67,0.35), 0 8px 32px -8px rgba(255,85,67,0.35)',
        hero: '0 40px 80px -20px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04)',
      },
      transitionDuration: {
        fast: '120ms',
        base: '200ms',
        slow: '420ms',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-dot': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.4' },
        },
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        'caret-blink': {
          '0%, 70%, 100%': { opacity: '1' },
          '20%, 50%': { opacity: '0' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.5s ease-out',
        'pulse-dot': 'pulse-dot 1.4s ease-in-out infinite',
        shimmer: 'shimmer 1.8s ease-in-out infinite',
        'caret-blink': 'caret-blink 1.1s ease-in-out infinite',
        marquee: 'marquee 40s linear infinite',
      },
    },
  },
  plugins: [],
};
