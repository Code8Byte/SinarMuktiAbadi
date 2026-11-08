export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      colors: {
        // Skala `slate` SENGAJA di-override jadi netral hangat, bukan abu-abu kebiruan
        // bawaan Tailwind. Seluruh view sudah memakai slate-*, jadi satu blok ini
        // mengubah warna seluruh aplikasi jadi cream/hitam tanpa menyentuh view.
        // slate-100 = cream yang diminta, slate-900 = hitam yang diminta.
        slate: {
          50: '#faf8f3', 100: '#f3eee3', 200: '#e6ded0', 300: '#d2c8b6',
          400: '#a9a096', 500: '#7d7669', 600: '#5c564c', 700: '#403b34',
          800: '#2a2621', 900: '#111111',
        },
        // Aksen: burnt orange. Tombol, tab aktif, dan arti "perlu perhatian".
        brand: {
          50: '#fdf4ef', 100: '#fbe6d9', 200: '#f6c8ad', 300: '#efa37a',
          400: '#e67845', 500: '#d9541e', 600: '#c04517', 700: '#9e3714',
          800: '#7c2d13', 900: '#632611',
        },
        // Arti "selesai/lunas". Hijau diredam supaya menyatu dengan cream.
        olive: {
          50: '#f3f7f0', 100: '#e3ecdd', 200: '#c6d9bc', 300: '#9dbf8d',
          400: '#74a35f', 500: '#4d7c3f', 600: '#3f6833', 700: '#33522a',
          800: '#2a4123', 900: '#23361e',
        },
        // Arti "masalah/telat". Merah tua, sengaja jelas beda dari burnt orange.
        rust: {
          50: '#fdf3f2', 100: '#fbe2df', 200: '#f6c2bc', 300: '#ec948a',
          400: '#dc6154', 500: '#c33d2f', 600: '#a62b1f', 700: '#8a231a',
          800: '#701e17', 900: '#5c1a14',
        },
        // Permukaan kartu: putih hangat, bukan putih tajam, supaya tidak berkelahi dengan cream.
        surface: '#fffdf8',
      },
    },
  },
  plugins: [],
}
