/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: { DEFAULT: '#0b0d10', elevated: '#12151a', panel: '#161a21' },
        border: { DEFAULT: '#222831', subtle: '#1a1e25' },
        accent: { DEFAULT: '#6aa6ff', muted: '#3b5a8a' },
        text: { DEFAULT: '#e6e9ef', muted: '#8a92a1', dim: '#5b6270' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
