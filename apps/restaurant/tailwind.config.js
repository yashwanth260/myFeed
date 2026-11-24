/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Plus Jakarta Sans', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        heading: ['Poppins', 'Plus Jakarta Sans', 'sans-serif'],
      },
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.4, 0, 0.2, 1)',
      },
      colors: {
        gold: {
          light: '#F5D77A',
          DEFAULT: '#D4AF37',
          deep: '#B8860B',
        },
        surface: {
          page: '#FFFBF0',
          card: '#FFFFFF',
          inner: '#F8F5EC',
        },
        feedoText: {
          primary: '#1A1A1A',
          secondary: '#5C5C5C',
          muted: '#8C8C8C',
        },
        feedoBorder: '#EAE4D3',
        feedo: {
          50:  '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#D4AF37', // Feedo Primary Gold
          600: '#B8860B', // Feedo Deep Gold
          700: '#92400e',
          800: '#78350f',
          900: '#451a03',
        },
        brand: {
          green:   '#10b981',
          emerald: '#059669',
          amber:   '#f59e0b',
          red:     '#ef4444',
          blue:    '#3b82f6',
          dark:    '#0f172a',
          surface: '#1e293b',
        }
      },
      borderRadius: {
        '4xl': '2rem',
        '5xl': '2.5rem',
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'bounce-slow':  'bounce 2s infinite',
        'spin-slow':    'spin 8s linear infinite',
      }
    },
  },
  plugins: [],
}
