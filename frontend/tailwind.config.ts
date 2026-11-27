import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "var(--font-cairo)",
          "var(--font-ibm-plex)",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "sans-serif",
        ],
        display: [
          "var(--font-cairo)",
          "var(--font-ibm-plex)",
          "system-ui",
          "sans-serif",
        ],
      },
      colors: {
        navy: {
          950: "#0B1120",
          900: "#0F172A",
          800: "#172554",
          700: "#1E3A8A",
        },
        violetBrand: {
          400: "#A78BFA",
          500: "#8B5CF6",
          600: "#7C3AED",
          700: "#6D28D9",
        },
      },
      boxShadow: {
        glass: "0 12px 40px -12px rgba(15, 23, 42, 0.14)",
        "glass-dark": "0 16px 48px -12px rgba(2, 6, 23, 0.65)",
        glow: "0 0 36px -6px rgba(124, 58, 237, 0.45)",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        floatSlow: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        shimmer: "shimmer 2.2s linear infinite",
        "float-slow": "floatSlow 5s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
