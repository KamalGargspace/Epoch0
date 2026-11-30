/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bank: {
          navy: '#0F172A',
          blue: '#1E3A8A',
          accent: '#2563EB',
        },
      },
    },
  },
  plugins: [],
};
