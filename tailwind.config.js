/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#1B365D',
          'navy-dark': '#132743',
          'navy-light': '#2A4D7E',
          emerald: '#059669',
          'emerald-light': '#10B981',
          amber: '#D97706',
          crimson: '#DC2626',
        },
      },
      fontFamily: {
        heading: ['Prompt', 'Sarabun', 'sans-serif'],
        sans: ['Sarabun', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
