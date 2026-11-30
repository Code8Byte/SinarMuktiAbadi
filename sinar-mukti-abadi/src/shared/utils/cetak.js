// Printer dot matrix, kertas continuous form lebar 9,5" (24,1 cm).
// Isi muat setengah lembar (14 cm) -> cetak 14 cm; lebih panjang -> satu lembar penuh 28 cm.
export const LEBAR_CM = 24.1
const PX_PER_CM = 96 / 2.54

export function tinggiKertas(tinggiIsiPx) {
  return tinggiIsiPx <= 14 * PX_PER_CM ? 14 : 28
}

export function cetak() {
  const area = document.querySelector('.print-area')
  const tinggi = tinggiKertas(area ? area.scrollHeight : 0)
  let style = document.getElementById('ukuran-kertas')
  if (!style) {
    style = document.createElement('style')
    style.id = 'ukuran-kertas'
    document.head.appendChild(style)
  }
  // SJ & invoice: Letter 8,5 x 11 in = ukuran kertas di driver Epson LQ-310, jadi Fit/Actual size sama persis.
  const letter = area?.matches('.sj-print, .inv-print')
  const ukuran = letter ? '8.5in 11in' : `${LEBAR_CM}cm ${tinggi}cm`
  style.textContent = `@page { size: ${ukuran}; margin: 0; }`
  window.print()
}
