/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        void: 'rgb(var(--nordic-void-rgb) / <alpha-value>)',
        card: 'rgb(var(--nordic-card-rgb) / <alpha-value>)',
        form: 'rgb(var(--nordic-form-rgb) / <alpha-value>)',
        forest: 'rgb(var(--nordic-forest-void-rgb) / <alpha-value>)',
        'forest-surface': 'rgb(var(--nordic-forest-surface-rgb) / <alpha-value>)',
        pine: 'rgb(var(--nordic-pine-rgb) / <alpha-value>)',
        'pine-green': 'rgb(var(--nordic-pine-green-rgb) / <alpha-value>)',
        moss: 'rgb(var(--nordic-moss-rgb) / <alpha-value>)',
        cobalt: 'rgb(var(--nordic-cobalt-rgb) / <alpha-value>)',
        'cobalt-deep': 'rgb(var(--nordic-cobalt-deep-rgb) / <alpha-value>)',
        eucalyptus: 'rgb(var(--nordic-eucalyptus-rgb) / <alpha-value>)',
        spruce: 'rgb(var(--nordic-spruce-rgb) / <alpha-value>)',
        waters: 'rgb(var(--nordic-waters-rgb) / <alpha-value>)',
        sage: 'rgb(var(--nordic-sage-rgb) / <alpha-value>)',
        glacier: 'rgb(var(--nordic-blue-rgb) / <alpha-value>)',
        wool: 'rgb(var(--nordic-wool-rgb) / <alpha-value>)',
        pastel: 'rgb(var(--nordic-pastel-rgb) / <alpha-value>)',
        dim: 'rgb(var(--nordic-text-dim-rgb) / <alpha-value>)',
        coral: 'rgb(var(--nordic-coral-rgb) / <alpha-value>)',
        aurora: 'rgb(var(--nordic-aurora-rgb) / <alpha-value>)',
        // The clearance-deficit amber: the fixed colour of a too-close key's cap (`--key-deficit`, tokens.css),
        // so the geometry health pill's deficit count reads as the cap does in every theme.
        deficit: 'rgb(var(--key-deficit-rgb) / <alpha-value>)',
        amethyst: 'rgb(var(--nordic-amethyst-rgb) / <alpha-value>)',
        rust: 'rgb(var(--nordic-rust-rgb) / <alpha-value>)',
        create: 'rgb(var(--nordic-pine-green-rgb) / <alpha-value>)',
        destruct: 'rgb(var(--nordic-coral-rgb) / <alpha-value>)',
        info: 'rgb(var(--nordic-aurora-rgb) / <alpha-value>)',
        hardware: 'rgb(var(--nordic-amethyst-rgb) / <alpha-value>)',
        // The `--nordic-action-create*` token family (per-theme
        // solid fill + translucent tint) is distinct from the `create` alias above
        // (which reads the unrelated pine-green token) -- these read the actual
        // action-create CSS variables directly for the hand measurement modal's
        // green submit button. There is no matching `action-destruct*` pair: every
        // overlay close X is on the `coral`/`destruct` alert-red token, through the
        // shared `OverlayCloseButton`.
        'action-create': 'var(--nordic-action-create)',
        'action-create-bg': 'var(--nordic-action-create-bg)',
      },
      borderColor: {
        subtle: 'var(--nordic-border-subtle)',
        DEFAULT: 'var(--nordic-border)',
        hover: 'var(--nordic-border-hover)',
        active: 'var(--nordic-border-active)',
        focus: 'var(--nordic-border-focus)',
        sage: 'rgb(var(--nordic-sage-rgb) / 0.45)',
        create: 'var(--nordic-action-create-border)',
        destruct: 'var(--nordic-action-destruct-border)',
        info: 'var(--nordic-action-info-border)',
        hardware: 'var(--nordic-action-hardware-border)',
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Symbols 2', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      // Named rem replacements for the arbitrary `text-[Npx]` literals
      // that used to pin telemetry/badge text to a fixed pixel size. Each value is
      // the legacy pixel size expressed as a fraction of the 16px Tailwind base
      // (`Npx / 16`), so it rides the same root-font-size scale as every other
      // rem-based Tailwind class (see `html { font-size: 18px }` in tokens.css)
      // instead of staying pinned to a literal pixel value.
      fontSize: {
        '3xs': '0.5625rem',   // 9px-at-16 (renders 10.125px at the 18px root)
        '2xs': '0.625rem',    // 10px-at-16 (renders 11.25px at the 18px root)
        'xs-plus': '0.6875rem', // 11px-at-16 (renders 12.375px at the 18px root)
      },
      boxShadow: {
        'nordic': '0 4px 20px -2px rgba(0, 0, 0, 0.5), 0 0 0 1px var(--nordic-blue-20)',
        'nordic-pine': '0 4px 20px -2px rgba(0, 0, 0, 0.5), 0 0 0 1px var(--nordic-pine-20)',
        'nordic-glow': '0 0 15px -3px var(--nordic-waters-30)',
        'nordic-coral': '0 0 10px rgba(191, 97, 106, 0.30)',
        'nordic-amber': '0 0 10px rgba(235, 203, 139, 0.25)',
        'nordic-amethyst': '0 0 10px rgba(180, 142, 173, 0.25)',
        'nordic-rust': '0 0 10px rgba(208, 135, 112, 0.30)',
      },
    },
  },
  plugins: [],
};
