import type { Config } from 'tailwindcss';
// Палитра: молочный, лён, песок, нежно-розовый, приглушённый зелёный, тёплый графит.
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        milk: '#FBF8F2', linen: '#F3ECE0', sand: '#E6D9C4', blush: '#EBD9D0',
        sage: '#6F7F67', 'sage-dark': '#56654F', ink: '#3A322C', 'ink-soft': '#6B6058',
      },
      fontFamily: {
        display: ['Cormorant', 'Georgia', 'serif'],
        sans: ['Jost', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
