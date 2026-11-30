/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bank: {
          navy: '#0D3166',
          blue: '#1858A8',
          accent: '#2563EB',
        },
      },
    },
  },
  plugins: [],
};
