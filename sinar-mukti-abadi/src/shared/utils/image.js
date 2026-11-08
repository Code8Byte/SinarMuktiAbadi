// Seluruh database disimpan sebagai SATU string JSON di localStorage (kuota ~5MB),
// jadi foto bukti transfer tidak boleh disimpan mentah: satu foto ponsel 3MB saja
// sudah cukup untuk membuat penyimpanan gagal, dan ketika itu terjadi SELURUH data
// berhenti tersimpan. Karena itu gambar selalu diperkecil dulu, dan ada batas keras.

export const MAKS_SISI = 1200
export const MAKS_BYTE = 400 * 1024 // ~400KB per bukti

export function kecilkanGambar(file, maksSisi = MAKS_SISI) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Tidak ada berkas.'))
    if (!String(file.type).startsWith('image/')) {
      return reject(new Error('Bukti transfer harus berupa gambar (JPG atau PNG).'))
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Berkas tidak bisa dibaca.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Berkas itu bukan gambar yang bisa dibuka.'))
      img.onload = () => {
        const skala = Math.min(1, maksSisi / Math.max(img.width, img.height))
        const kanvas = document.createElement('canvas')
        kanvas.width = Math.max(1, Math.round(img.width * skala))
        kanvas.height = Math.max(1, Math.round(img.height * skala))
        const ctx = kanvas.getContext('2d')
        // Latar putih: PNG transparan kalau dijadikan JPEG akan jadi hitam.
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, kanvas.width, kanvas.height)
        ctx.drawImage(img, 0, 0, kanvas.width, kanvas.height)

        // Turunkan mutu bertahap sampai masuk batas; kalau tetap tidak masuk, tolak
        // dengan terang-terangan daripada diam-diam merusak penyimpanan.
        let hasil = ''
        for (const mutu of [0.72, 0.6, 0.5, 0.4, 0.3]) {
          hasil = kanvas.toDataURL('image/jpeg', mutu)
          if (hasil.length * 0.75 <= MAKS_BYTE) break
        }
        if (hasil.length * 0.75 > MAKS_BYTE) {
          return reject(new Error('Gambarnya terlalu besar walau sudah diperkecil. Coba potong gambarnya atau pakai foto lain.'))
        }
        resolve(hasil)
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}
