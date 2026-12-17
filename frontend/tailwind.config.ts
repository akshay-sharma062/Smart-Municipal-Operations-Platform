import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#070d19',
          900: '#0b1426',
          800: '#13203b',
          700: '#1c2e52',
        },
      },
    },
  },
  plugins: [],
};

export default config;

