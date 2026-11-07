export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      colors: {
        // Sinar Tekindo = teal. SMA memakai biru, jadi warna ini yang membedakan
        // kedua aplikasi sekali pandang. Sengaja BUKAN emerald: emerald sudah
        // berarti "selesai/lunas" di kosakata warna (src/assets/main.css), dan
        // warna identitas tidak boleh bertabrakan dengan arti itu.
        brand: {
          50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4',
          400: '#2dd4bf', 500: '#14b8a6', 600: '#0d9488', 700: '#0f766e',
          800: '#115e59', 900: '#134e4a',
        },
      },
    },
  },
  plugins: [],
}
