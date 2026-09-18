import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/{**,.client,.server}/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ivory: "#FAF9F5",
        paper: "#FFFFFF",
        slate: "#141413",
        clay: {
          DEFAULT: "#D97757",
          dark: "#B85C3E",
          light: "#FBF3F0",
        },
        oat: "#E3DACC",
        olive: "#788C5D",
        warm: {
          50: "#FDFCFB",
          100: "#F0EEE6",
          200: "#E6E3DA",
          300: "#D1CFC5",
          400: "#ABAB9E",
          500: "#87867F",
          700: "#3D3D3A",
          900: "#141413",
        },
      },
      fontFamily: {
        serif: [
          'Newsreader',
          '"Noto Serif SC"',
          '"Source Han Serif SC"',
          '"Songti SC"',
          'STSong',
          'ui-serif',
          'Georgia',
          'serif',
        ],
        sans: [
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Noto Sans SC"',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          'ui-monospace',
          '"SF Mono"',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      boxShadow: {
        warm: "0 10px 30px rgba(20, 20, 19, 0.08)",
        "warm-lg": "0 14px 38px rgba(20, 20, 19, 0.12)",
      },
    },
  },
  plugins: [],
} satisfies Config;
