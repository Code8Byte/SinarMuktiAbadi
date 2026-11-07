function escapeCell(value) {
  const s = value == null ? '' : String(value)
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function exportCsv(filename, columns, rows) {
  const header = columns.map((c) => escapeCell(c.label)).join(';')
  const body = rows
    .map((row) => columns.map((c) => escapeCell(c.raw ? c.raw(row) : row[c.key])).join(';'))
    .join('\n')
  const blob = new Blob(['﻿' + header + '\n' + body], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
