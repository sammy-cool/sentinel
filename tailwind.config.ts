import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#FAF9F5", // Warm serene paper/canvas
        paper: {
          50: "#FCFCF9",
          100: "#FAF9F5",
          200: "#F3F2EB",
          300: "#EAE8DD",
          400: "#DEDBCF",
          500: "#C4BFAD",
        },
        forest: {
          50: "#F1F7F3",
          100: "#E0EEE4",
          200: "#C2DECB",
          300: "#97C5A7",
          400: "#5CA277",
          500: "#2D774E",
          600: "#1B5637",
          700: "#14422A",
          800: "#103623", // Brand primary dark forest
          900: "#0C2719",
          950: "#06150D",
        },
        sage: {
          50: "#F5F8F6",
          100: "#E9F0EB",
          200: "#D4E3D8",
          300: "#B6CEBD",
          400: "#8FAFA2",
          500: "#69907E",
          600: "#4D705F",
          700: "#3A5548",
        },
        coral: {
          50: "#FDF4EE",
          100: "#FCE6D9",
          200: "#F9CDB5",
          300: "#F4A783",
          400: "#ED7A4B",
          500: "#DF5626",
          600: "#B83B14",
          700: "#8F2C0D",
        },
        sand: {
          50: "#FDFCFA",
          100: "#FAF7F0",
          200: "#F4EFE2",
          300: "#ECE2CD",
          400: "#E0D0B0",
        },
        ink: {
          900: "#17201B", // Primary text
          800: "#2B3831",
          700: "#3F4E46",
          600: "#57675E",
          500: "#73837A",
          400: "#98A69E",
          300: "#C1CDC6",
          200: "#DFE5E1",
          100: "#EFF2F0",
        },
        border: {
          subtle: "#EAECE6",
          DEFAULT: "#DFE3DA",
          strong: "#C8CEC2",
        }
      },
      fontFamily: {
        serif: ["Newsreader", "Playfair Display", "Georgia", "Cambria", "serif"],
        sans: ["Plus Jakarta Sans", "Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        'soft': '0 1px 3px rgba(18, 56, 38, 0.04), 0 4px 12px rgba(18, 56, 38, 0.03)',
        'elevated': '0 2px 8px rgba(18, 56, 38, 0.05), 0 12px 24px rgba(18, 56, 38, 0.04)',
        'dropdown': '0 4px 20px rgba(18, 56, 38, 0.08), 0 1px 3px rgba(18, 56, 38, 0.04)',
      },
      borderRadius: {
        'sm': '6px',
        'DEFAULT': '8px',
        'md': '10px',
        'lg': '12px',
        'xl': '16px',
        '2xl': '20px',
        '3xl': '28px',
      }
    },
  },
  plugins: [],
};
export default config;
