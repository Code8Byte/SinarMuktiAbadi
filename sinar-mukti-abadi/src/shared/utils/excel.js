// Unduh .xlsx asli. Library dimuat hanya saat tombol ditekan.
const ISO = /^\d{4}-\d{2}-\d{2}$/

function cell(value, jenis) {
  if (value == null || value === '') return null
  if (jenis === 'tgl' && ISO.test(String(value).slice(0, 10))) {
    return { value: new Date(String(value).slice(0, 10) + 'T00:00:00Z'), type: Date, format: 'dd/mm/yyyy' }
  }
  if (typeof value === 'number') return { value, type: Number, format: jenis === 'rp' ? '#,##0' : undefined }
  return { value: String(value), type: String }
}

// sheet = { name, cols: [[label, fn, jenis?]], rows }
export function sheetData(sheet) {
  return [
    sheet.cols.map(([label]) => ({ value: label, fontWeight: 'bold' })),
    ...sheet.rows.map((r) => sheet.cols.map(([, fn, jenis]) => cell(fn(r), jenis))),
  ]
}

// Kolom DataTable ({key,label,raw,align}) jadi satu sheet. Angka kanan = rupiah, tanggal ISO = tanggal.
export function sheetDariKolom(name, columns, rows) {
  const cols = columns
    .filter((c) => c.label && c.key !== 'aksi')
    .map((c) => {
      const fn = (r) => (c.raw ? c.raw(r) : r[c.key])
      const contoh = rows.map(fn).find((v) => v != null && v !== '')
      const jenis = typeof contoh === 'number' ? 'rp' : ISO.test(String(contoh ?? '')) ? 'tgl' : undefined
      return [c.label, fn, jenis]
    })
  return { name, cols, rows }
}

export async function unduhExcel(filename, sheets) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  await writeExcelFile(sheets.map((s) => ({
    data: sheetData(s),
    sheet: s.name,
    stickyRowsCount: 1,
    columns: s.cols.map(([label]) => ({ width: Math.max(10, label.length + 4) })),
  }))).toFile(filename)
}
