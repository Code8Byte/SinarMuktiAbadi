import { company } from '@/config/company'

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

export function padNumber(seq) {
  return String(seq).padStart(3, '0')
}

// Contoh: 471/SJ/SMA/XI/26. Bulan dan tahun mengikuti tanggal dokumen.
export function docNumber(seq, code, date, suffix = '') {
  const [year, month] = (date || new Date().toISOString().slice(0, 10)).split('-')
  return `${padNumber(seq)}${suffix}/${code}/${company.shortName}/${ROMAN_MONTHS[Number(month) - 1]}/${year.slice(2)}`
}

// Tahap pengiriman 1, 2, 3 tampil sebagai A, B, C.
export function tahapLabel(n) {
  return String.fromCharCode(64 + Number(n))
}

// 471/NS/SMA/XI/26 -> 471
export function shortNumber(no) {
  return /^\d/.test(String(no)) ? String(no).split('/')[0] : no
}
