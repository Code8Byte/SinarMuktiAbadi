export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      colors: {
        // Palet ikut logo CV Sinar Mukti Abadi: hijau #00A651, hijau muda #8DC63F,
        // hitam, dan oranye roda gigi. `slate` di-override jadi abu netral supaya
        // seluruh view (yang memakai slate-*) ikut tanpa disentuh.
        slate: {
          50: '#f8faf8', 100: '#f1f4f1', 200: '#e2e8e2', 300: '#cbd4cb',
          400: '#98a398', 500: '#6a746a', 600: '#4b534b', 700: '#333933',
          800: '#212521', 900: '#111311',
        },
        // Aksen utama: hijau logo. Tombol, menu aktif, tautan.
        brand: {
          50: '#e8f7ee', 100: '#c9ecd7', 200: '#95d9b0', 300: '#5cc486',
          400: '#22b061', 500: '#00a651', 600: '#008f45', 700: '#00753a',
          800: '#005c2e', 900: '#004725',
        },
        // Arti "selesai/lunas": hijau muda logo.
        olive: {
          50: '#f3f9ea', 100: '#e4f2cf', 200: '#cbe6a3', 300: '#aed673',
          400: '#8dc63f', 500: '#72a82c', 600: '#5a8822', 700: '#476b1c',
          800: '#39551a', 900: '#2f4618',
        },
        // Arti "perlu perhatian": oranye roda gigi di logo.
        accent: {
          50: '#fef5ea', 100: '#fde6c8', 200: '#fbcb8f', 300: '#f9ae56',
          400: '#f7941d', 500: '#e07d0b', 600: '#bb6508', 700: '#94500a',
          800: '#78410d', 900: '#63370e',
        },
        // Arti "masalah/telat": merah tua.
        rust: {
          50: '#fdf3f2', 100: '#fbe2df', 200: '#f6c2bc', 300: '#ec948a',
          400: '#dc6154', 500: '#c33d2f', 600: '#a62b1f', 700: '#8a231a',
          800: '#701e17', 900: '#5c1a14',
        },
        surface: '#ffffff',
      },
    },
  },
  plugins: [],
}
