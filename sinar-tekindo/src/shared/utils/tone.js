// Kosakata warna, satu warna satu arti (definisi kelasnya di src/assets/main.css):
//   slate = belum mulai/netral   brand = sedang jalan/aksi normal
//   amber = perlu perhatian/sebagian   rose = masalah/telat   emerald = selesai/lunas
//
// Nama kelasnya WAJIB muncul utuh sebagai teks di file ini. Tailwind memindai teks
// sumber untuk menentukan kelas mana yang dipertahankan, termasuk kelas di
// @layer components, jadi 'tone-' + tone akan membuat semuanya ter-purge dari
// CSS hasil build dan warnanya hilang tanpa error apa pun saat build.
const TONE_CLASS = {
  slate: 'tone-slate',
  brand: 'tone-brand',
  amber: 'tone-amber',
  rose: 'tone-rose',
  emerald: 'tone-emerald',
}

export const TONES = Object.keys(TONE_CLASS)

export function toneClass(tone) {
  return TONE_CLASS[tone] || TONE_CLASS.slate
}
