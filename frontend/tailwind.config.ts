import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        ink: {
          bg: "#0c0b0a",
          surface: "#141311",
          elevated: "#1b1916",
          bone: "#f4efe6",
          muted: "#9b9387",
          vermilion: "#ff4d2e",
          brass: "#e5a93c",
        },
      },
    },
  },
  plugins: [],
};

export default config;
