import type { Config } from "tailwindcss";

const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    screens: { sm: "640px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1536px", "3xl": "1800px" },
    extend: {
      colors: {
        bg: v("bg"),
        surface: { 1: v("surface-1"), 2: v("surface-2"), 3: v("surface-3"), inverse: v("surface-inverse") },
        fg: {
          DEFAULT: v("text-primary"),
          secondary: v("text-secondary"),
          muted: v("text-muted"),
          inverse: v("text-inverse"),
          "on-accent": v("text-on-accent"),
        },
        line: { DEFAULT: v("border"), strong: v("border-strong") },
        /** Tide: the single accent, reserved for action and focus. */
        accent: { DEFAULT: v("accent"), hover: v("accent-hover"), text: v("accent-text") },
        gain: v("gain"),
        loss: v("loss"),
        caution: v("caution"),
        info: v("info"),
        neutral: v("neutral"),
        focus: v("focus-ring"),
      },
      fontFamily: {
        serif: ["var(--font-serif)", "ui-serif", "Georgia", "serif"],
        sans: ["var(--font-ui)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        xs: "var(--radius-xs)",
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
        pill: "var(--radius-pill)",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
      },
      transitionDuration: { fast: "var(--motion-fast)", base: "var(--motion-base)", slow: "var(--motion-slow)" },
      transitionTimingFunction: { standard: "var(--ease-standard)", emphasized: "var(--ease-emphasized)" },
      spacing: { sidebar: "var(--sidebar-w)", topbar: "var(--topbar-h)", bottomnav: "var(--bottomnav-h)" },
      keyframes: {
        "flash-up": { "0%": { backgroundColor: "rgb(var(--gain) / 0.16)" }, "100%": { backgroundColor: "transparent" } },
        "flash-down": { "0%": { backgroundColor: "rgb(var(--loss) / 0.16)" }, "100%": { backgroundColor: "transparent" } },
        "pulse-dot": { "0%,100%": { opacity: "1" }, "50%": { opacity: "0.35" } },
        shimmer: { "0%": { backgroundPosition: "-400px 0" }, "100%": { backgroundPosition: "400px 0" } },
        "toast-in": { "0%": { opacity: "0", transform: "translateY(8px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        "spin-slow": { to: { transform: "rotate(360deg)" } },
        swell: { "0%,100%": { transform: "scaleY(0.72)" }, "50%": { transform: "scaleY(1)" } },
      },
      animation: {
        "flash-up": "flash-up var(--motion-flash) var(--ease-standard)",
        "flash-down": "flash-down var(--motion-flash) var(--ease-standard)",
        "pulse-dot": "pulse-dot 1.6s ease-in-out infinite",
        shimmer: "shimmer 1.4s linear infinite",
        "toast-in": "toast-in var(--motion-base) var(--ease-standard)",
        "spin-slow": "spin-slow 1.2s linear infinite",
        swell: "swell 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
