/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Cinzel"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        alabaster: '#f4efe6',
        gold: {
          300: '#f5d98e',
          400: '#e6b84c',
          500: '#c9972e',
          600: '#9e721b',
        },
        obsidian: '#111018',
        crimson: {
          400: '#e64966',
          500: '#c92a48',
          600: '#961932',
        },
      },
    },
  },
  plugins: [],
};
