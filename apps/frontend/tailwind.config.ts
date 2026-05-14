import type { Config } from "tailwindcss";
import { heroui } from "@heroui/react";

export default {
  content: [
    "./src/**/*.{js,ts,jsx,tsx}",
    "../../node_modules/@heroui/theme/dist/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {},
  },
  darkMode: "class",
  plugins: [
    heroui({
      themes: {
        light: {
          colors: {
            secondary: "#4F39F6",
            primary: "black",
          },
        },
        dark: {
          colors: {
            secondary: "#4F39F6",
          },
        },
      },
    }),
  ],
} satisfies Config;
