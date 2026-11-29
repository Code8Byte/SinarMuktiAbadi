const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function rupiah(value) {
  const n = Number(value || 0)
  return 'Rp ' + n.toLocaleString('id-ID', { maximumFractionDigits: 0 })
}


export function tanggal(value) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '-'
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

const MONTHS_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

export function bulan(value) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '-' : MONTHS_LONG[d.getMonth()]
}

export function tanggalPanjang(value) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '-'
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`
}

export function today() {
  return new Date().toISOString().slice(0, 10)
}

export function addDays(dateStr, days) {
  const d = new Date(dateStr)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}


const SATUAN = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas']
function eja(n) {
  if (n < 12) return SATUAN[n]
  if (n < 20) return eja(n - 10) + ' Belas'
  if (n < 100) return (eja(Math.floor(n / 10)) + ' Puluh ' + eja(n % 10)).trim()
  if (n < 200) return ('Seratus ' + eja(n - 100)).trim()
  if (n < 1000) return (eja(Math.floor(n / 100)) + ' Ratus ' + eja(n % 100)).trim()
  if (n < 2000) return ('Seribu ' + eja(n - 1000)).trim()
  for (const [v, nama] of [[1e12, 'Triliun'], [1e9, 'Miliar'], [1e6, 'Juta'], [1e3, 'Ribu']]) {
    if (n >= v) return (eja(Math.floor(n / v)) + ' ' + nama + ' ' + eja(n % v)).trim()
  }
}

// 1398600 -> "Satu Juta Tiga Ratus Sembilan Puluh Delapan Ribu Enam Ratus Rupiah"
export function terbilang(n) {
  n = Math.round(Number(n) || 0)
  return (n === 0 ? 'Nol' : eja(n)) + ' Rupiah'
}
