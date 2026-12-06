import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-manrope)", "system-ui", "sans-serif"],
        display: ["var(--font-antonio)", "system-ui", "sans-serif"],
      },
      colors: {
        cream: "#f5efe2",
        ink: "#151510",
        cyanGlow: "#22d3ee",
        violetGlow: "#a855f7",
        magentaGlow: "#ec4899",
      },
    },
  },
  plugins: [],
};

export default config;
