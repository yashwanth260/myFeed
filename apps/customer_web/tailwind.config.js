/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        feedo: {
          black: '#0A0A0D',
          dark: '#121217',
          card: '#181820',
          cardHover: '#1F1F2B',
          border: '#2A2A38',
          gold: {
            DEFAULT: '#D4AF37',
            light: '#F5D061',
            dark: '#AA820A',
            50: '#FDFBF4',
            100: '#FBF5E4',
            200: '#F5E6BD',
            300: '#EED696',
            400: '#E4C365',
            500: '#D4AF37',
            600: '#B59021',
            700: '#8A6C13',
            800: '#604A0B',
            900: '#3A2C04',
          },
          muted: '#8E8EA0',
          light: '#F8F9FA'
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'gold-glow': '0 0 25px rgba(212, 175, 55, 0.25)',
        'gold-sm': '0 0 10px rgba(212, 175, 55, 0.18)',
        'card-dark': '0 10px 30px -10px rgba(0, 0, 0, 0.7)',
      },
      backgroundImage: {
        'gold-gradient': 'linear-gradient(135deg, #F5D061 0%, #D4AF37 50%, #AA820A 100%)',
        'gold-subtle': 'linear-gradient(180deg, rgba(212, 175, 55, 0.12) 0%, rgba(212, 175, 55, 0.02) 100%)',
        'dark-gradient': 'linear-gradient(180deg, #16161E 0%, #0D0D11 100%)',
      }
    },
  },
  plugins: [],
}

