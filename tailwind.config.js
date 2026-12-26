/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Pretendard Variable"',
          'Pretendard',
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'sans-serif',
        ],
        // Pretendard before the generic font: Korean has no glyphs in the ones above, and the
        // system fallback for monospaced Korean is a bitmap-like typeface.
        mono: [
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          '"Pretendard Variable"',
          'Pretendard',
          'monospace',
        ],
      },
      colors: {
        surface: {
          canvas: 'var(--surface-canvas)',
          panel: 'var(--surface-panel)',
          elevated: 'var(--surface-elevated)',
        },
        hairline: 'var(--border-hairline)',
        strong: 'var(--border-strong)',
        ink: {
          primary: 'var(--ink-primary)',
          secondary: 'var(--ink-secondary)',
          muted: 'var(--ink-muted)',
        },
        brand: {
          DEFAULT: 'var(--brand)',
          hover: 'var(--brand-hover)',
          subtle: 'var(--brand-subtle)',
          /* Backgrounds under white text; the plain brand color is too light for that in dark mode. */
          solid: 'var(--brand-solid)',
          'solid-hover': 'var(--brand-solid-hover)',
        },
      },
    },
  },
  plugins: [],
}
