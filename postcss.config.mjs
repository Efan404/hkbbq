// PostCSS config for Vite (and other bundlers).
// Enables Tailwind CSS v4 via the official PostCSS plugin, plus Autoprefixer.
//
// Ref:
// - Tailwind v4: use `@tailwindcss/postcss`
// - Vite: picks up `postcss.config.*` automatically

export default {
  plugins: {
    "@tailwindcss/postcss": {},
    autoprefixer: {},
  },
};
