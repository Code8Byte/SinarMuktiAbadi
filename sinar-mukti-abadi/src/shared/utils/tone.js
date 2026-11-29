// Kosakata warna, satu warna satu arti (definisi kelasnya di src/assets/main.css):
//   netral    = belum mulai / tidak perlu tindakan
//   jalan     = sedang berjalan, aksi normal   (hitam di atas abu)
//   perhatian = perlu ditindak                 (oranye roda gigi logo)
//   masalah   = telat / salah                  (merah)
//   selesai   = lunas / tuntas                 (hijau muda logo)
//
// Nama kelasnya WAJIB muncul utuh sebagai teks di file ini. Tailwind memindai teks
// sumber untuk menentukan kelas mana yang dipertahankan, termasuk kelas di
// @layer components, jadi 'tone-' + tone akan membuat semuanya ter-purge dari
// CSS hasil build dan warnanya hilang tanpa error apa pun saat build.
const TONE_CLASS = {
  netral: 'tone-netral',
  jalan: 'tone-jalan',
  perhatian: 'tone-perhatian',
  masalah: 'tone-masalah',
  selesai: 'tone-selesai',
}

export const TONES = Object.keys(TONE_CLASS)

export function toneClass(tone) {
  return TONE_CLASS[tone] || TONE_CLASS.netral
}
