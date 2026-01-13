import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        hytale: {
          primary: '#4f46e5',
          secondary: '#7c3aed',
          dark: '#1e1b4b',
          light: '#f5f3ff',
        },
      },
    },
  },
  plugins: [],
};

export default config;
