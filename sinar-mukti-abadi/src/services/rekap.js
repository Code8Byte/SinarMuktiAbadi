// Rekap mengikuti Excel customer (SAMPLE RECAP PEMBELIAN / PENJUALAN): DATABASE dengan
// DP-1..3 + pelunasan, INVOICE, PEMBAYARAN, per supplier/customer, dan KAS BANK.
import { db, find } from './db'
import { shortNumber } from './numbering'

const METODE_LAMA = { cash: 'CASH-001', transfer: 'Transfer (lama)', giro: 'Giro (lama)' }

export function cashAccountOf(payment) {
  if (payment?.cashAccountId) return find('cashAccounts', payment.cashAccountId)
  // Pembayaran lama hanya punya `method`; cash pasti ke kas tunai.
  if (payment?.method === 'cash') return db.cashAccounts.find((a) => a.code === 'CASH-001') || null
  return null
}

export function cashAccountLabel(payment) {
  return cashAccountOf(payment)?.name || METODE_LAMA[payment?.method] || '-'
}

const urut = (payments) =>
  [...payments].sort((a, b) => String(a.paidAt).localeCompare(String(b.paidAt)) || a.id - b.id)

// Keterangan dihitung dari urutan, tidak disimpan, supaya tetap benar setelah ada yang dihapus.
export function labelPembayaran(payments, total) {
  const map = new Map()
  let jalan = 0
  let n = 0
  for (const p of urut(payments)) {
    jalan += Number(p.amount || 0)
    map.set(p.id, jalan >= Number(total) ? 'Lunas' : `DP-${++n}`)
  }
  return map
}

export function barisDatabase(total, payments) {
  const list = urut(payments)
  const label = labelPembayaran(list, total)
  const lunas = list.find((p) => label.get(p.id) === 'Lunas')
  const dp = list.filter((p) => p !== lunas)
  const r = { dp1: null, tglDp1: '', dp2: null, tglDp2: '', dp3: null, tglDp3: '', pelunasan: null, tglPelunasan: '', ketTambahan: '' }
  dp.slice(0, 2).forEach((p, i) => { r[`dp${i + 1}`] = Number(p.amount); r[`tglDp${i + 1}`] = p.paidAt })
  const sisaDp = dp.slice(2)
  if (sisaDp.length) {
    // Excel hanya punya 3 kolom DP: pembayaran ke-3 dst. dijumlah ke DP-3.
    r.dp3 = sisaDp.reduce((a, p) => a + Number(p.amount), 0)
    r.tglDp3 = sisaDp.at(-1).paidAt
    if (sisaDp.length > 1) r.ketTambahan = `DP-3 gabungan ${sisaDp.length} pembayaran`
  }
  if (lunas) { r.pelunasan = Number(lunas.amount); r.tglPelunasan = lunas.paidAt }
  r.nominalValid = list.reduce((a, p) => a + Number(p.amount || 0), 0)
  r.sisa = Math.max(0, Number(total) - r.nominalValid)
  return r
}

export function tempoHari(invoiceDate, dueDate) {
  if (!invoiceDate || !dueDate) return 0
  return Math.max(0, Math.round((new Date(dueDate) - new Date(invoiceDate)) / 86400000))
}

export function addDaysIso(iso, days) {
  const x = new Date(iso + 'T00:00:00Z')
  x.setUTCDate(x.getUTCDate() + Number(days || 0))
  return x.toISOString().slice(0, 10)
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const bulanNama = (iso) => (iso ? BULAN[Number(String(iso).slice(5, 7)) - 1] : '')

// Kolom: [label, fungsi nilai, jenis]. Jenis 'tgl' = tanggal ISO, 'rp' = angka.
const sheet = (name, cols, rows) => ({ name, cols, rows })

function sheetKasBank(payments, judulTotal) {
  return sheet('KAS BANK', [
    ['KODE', (a) => a.code], ['CASH DAN BANK', (a) => a.name], ['TYPE', (a) => a.type],
    [judulTotal, (a) => a.total, 'rp'],
  ], db.cashAccounts.map((a) => ({
    ...a,
    total: payments.filter((p) => cashAccountOf(p)?.id === a.id).reduce((s, p) => s + Number(p.amount || 0), 0),
  })))
}

/* ---------- Pembelian ---------- */
// `invoices` = baris purchaseInvoiceRows() yang sudah difilter.
export function sheetsPembelian(invoices) {
  const bayar = (inv) => db.purchasePayments.filter((p) => p.purchaseInvoiceId === inv.id)
  const sup = (inv) => find('suppliers', inv.supplierId) || {}
  const ids = new Set(invoices.map((i) => i.id))
  const payments = db.purchasePayments.filter((p) => ids.has(p.purchaseInvoiceId))

  const database = invoices.map((inv, i) => ({ no: i + 1, inv, s: sup(inv), ...barisDatabase(inv.total, bayar(inv)) }))
  const pembayaran = urut(payments).map((p) => {
    const inv = invoices.find((i) => i.id === p.purchaseInvoiceId)
    return { p, inv, ket: labelPembayaran(bayar(inv), inv.total).get(p.id) }
  })
  const supplierIds = [...new Set(invoices.map((i) => i.supplierId))]
  const perSupplier = db.suppliers.filter((s) => supplierIds.includes(s.id)).map((s) => {
    const mine = invoices.filter((i) => i.supplierId === s.id)
    const hutang = mine.reduce((a, i) => a + i.total, 0)
    const dibayar = mine.reduce((a, i) => a + i.paid, 0)
    return { s, jumlah: mine.length, hutang, dibayar, akhir: hutang - dibayar }
  })

  return [
    sheet('DATABASE', [
      ['NO', (r) => r.no, 'rp'], ['SUPPLIER', (r) => r.s.name], ['NO. NOTA', (r) => r.inv.invoiceNo],
      ['TGL. NOTA', (r) => r.inv.invoiceDate, 'tgl'], ['TEMPO', (r) => r.inv.tempoDays ?? tempoHari(r.inv.invoiceDate, r.inv.dueDate), 'rp'],
      ['TGL JT', (r) => r.inv.dueDate || r.inv.invoiceDate, 'tgl'], ['NOMINAL', (r) => r.inv.total, 'rp'],
      ['NOMINAL VALID', (r) => r.nominalValid, 'rp'],
      ['DP-1', (r) => r.dp1, 'rp'], ['TGL DP1', (r) => r.tglDp1, 'tgl'],
      ['DP-2', (r) => r.dp2, 'rp'], ['TGL DP2', (r) => r.tglDp2, 'tgl'],
      ['DP-3', (r) => r.dp3, 'rp'], ['TGL DP3', (r) => r.tglDp3, 'tgl'],
      ['PELUNASAN', (r) => r.pelunasan, 'rp'], ['TANGGAL PELUNASAN', (r) => r.tglPelunasan, 'tgl'],
      ['SISA', (r) => r.sisa, 'rp'], ['KETERANGAN', (r) => [r.inv.note, r.ketTambahan].filter(Boolean).join(' · ')],
    ], database),
    sheet('INVOICE', [
      ['TANGGAL', (r) => r.invoiceDate, 'tgl'], ['BULAN', (r) => bulanNama(r.invoiceDate)], ['TAHUN', (r) => String(r.invoiceDate).slice(0, 4)],
      ['NO. INVOICE', (r) => r.invoiceNo], ['KODE', (r) => sup(r).code], ['NAMA SUPPLIER', (r) => sup(r).name],
      ['TEMPO', (r) => r.tempoDays ?? tempoHari(r.invoiceDate, r.dueDate), 'rp'], ['NILAI INVOICE', (r) => r.total, 'rp'],
      ['JATUH TEMPO', (r) => r.dueDate || r.invoiceDate, 'tgl'], ['STATUS', (r) => (r.outstanding > 0 ? 'BELUM LUNAS' : 'LUNAS')],
    ], invoices),
    sheet('PEMBAYARAN', [
      ['TANGGAL', (r) => r.p.paidAt, 'tgl'], ['NO. INVOICE', (r) => r.inv.invoiceNo], ['KODE', (r) => cashAccountOf(r.p)?.code || ''],
      ['CASH DAN BANK', (r) => cashAccountLabel(r.p)], ['KET', (r) => r.ket.toUpperCase()], ['JUMLAH', (r) => Number(r.p.amount), 'rp'],
    ], pembayaran),
    sheet('SUPPLIER', [
      ['KODE', (r) => r.s.code], ['NAMA SUPPLIER', (r) => r.s.name], ['REKENING', (r) => r.s.bankAccount || ''], ['U/P', (r) => r.s.pic || ''],
      ['JUMLAH INVOICE', (r) => r.jumlah, 'rp'], ['HUTANG', (r) => r.hutang, 'rp'], ['PEMBAYARAN', (r) => r.dibayar, 'rp'], ['HUTANG AKHIR', (r) => r.akhir, 'rp'],
    ], perSupplier),
    sheetKasBank(payments, 'TOTAL'),
  ]
}

/* ---------- Penjualan ---------- */
// `invoices` = baris salesInvoiceRows() yang sudah difilter.
export function sheetsPenjualan(invoices) {
  const bayar = (inv) => db.receivablePayments.filter((p) => p.salesInvoiceId === inv.id)
  const cust = (inv) => find('customers', inv.customerId) || {}
  const ids = new Set(invoices.map((i) => i.id))
  const payments = db.receivablePayments.filter((p) => ids.has(p.salesInvoiceId))
  const tempo = (r) => (r.paymentType === 'tempo' ? tempoHari(r.invoiceDate, r.dueDate) : 0)

  const database = invoices.map((inv, i) => ({ no: i + 1, inv, c: cust(inv), ...barisDatabase(inv.total, bayar(inv)) }))
  const pembayaran = urut(payments).map((p) => {
    const inv = invoices.find((i) => i.id === p.salesInvoiceId)
    return { p, inv, ket: labelPembayaran(bayar(inv), inv.total).get(p.id) }
  })
  const custIds = [...new Set(invoices.map((i) => i.customerId))]
  const perCustomer = db.customers.filter((c) => custIds.includes(c.id)).map((c) => {
    const mine = invoices.filter((i) => i.customerId === c.id)
    const piutang = mine.reduce((a, i) => a + i.total, 0)
    const dibayar = mine.reduce((a, i) => a + i.paid, 0)
    return { c, jumlah: mine.length, piutang, dibayar, akhir: piutang - dibayar }
  })

  return [
    sheet('DATABASE', [
      ['NO', (r) => r.no, 'rp'], ['CUSTOMER', (r) => r.c.name], ['NO. SO', (r) => r.inv.soNo], ['TGL. SO', (r) => r.inv.soDate, 'tgl'],
      ['NO FAKTUR', (r) => r.inv.fakturNo || shortNumber(r.inv.invoiceNo)], ['TGL. FAKTUR', (r) => r.inv.invoiceDate, 'tgl'],
      ['TEMPO', (r) => tempo(r.inv), 'rp'], ['TANGGAL JT', (r) => r.inv.dueDate || r.inv.invoiceDate, 'tgl'],
      ['NOMINAL', (r) => r.inv.total, 'rp'], ['NOMINAL VALID', (r) => r.nominalValid, 'rp'],
      ['DP-1', (r) => r.dp1, 'rp'], ['TGL DP1', (r) => r.tglDp1, 'tgl'],
      ['DP-2', (r) => r.dp2, 'rp'], ['TGL DP2', (r) => r.tglDp2, 'tgl'],
      ['DP-3', (r) => r.dp3, 'rp'], ['TGL DP3', (r) => r.tglDp3, 'tgl'],
      ['PELUNASAN', (r) => r.pelunasan, 'rp'], ['TGL. PELUNASAN', (r) => r.tglPelunasan, 'tgl'],
      ['SISA', (r) => r.sisa, 'rp'], ['KETERANGAN', (r) => [r.inv.note, r.ketTambahan].filter(Boolean).join(' · ')],
    ], database),
    sheet('INVOICE', [
      ['TANGGAL', (r) => r.invoiceDate, 'tgl'], ['BULAN', (r) => bulanNama(r.invoiceDate)], ['TAHUN', (r) => String(r.invoiceDate).slice(0, 4)],
      ['NO. INVOICE', (r) => r.invoiceNo], ['KODE', (r) => cust(r).code], ['NAMA CUSTOMER', (r) => cust(r).name],
      ['TEMPO', (r) => tempo(r), 'rp'], ['NILAI INVOICE', (r) => r.total, 'rp'],
      ['JATUH TEMPO', (r) => r.dueDate || r.invoiceDate, 'tgl'], ['STATUS', (r) => (r.outstanding > 0 ? 'BELUM LUNAS' : 'LUNAS')],
    ], invoices),
    sheet('PEMBAYARAN', [
      ['TANGGAL', (r) => r.p.paidAt, 'tgl'], ['NO. INVOICE', (r) => r.inv.invoiceNo], ['KODE', (r) => cashAccountOf(r.p)?.code || ''],
      ['CASH DAN BANK', (r) => cashAccountLabel(r.p)], ['KETERANGAN', (r) => r.ket.toUpperCase()], ['JUMLAH', (r) => Number(r.p.amount), 'rp'],
    ], pembayaran),
    sheet('CUSTOMER', [
      ['KODE', (r) => r.c.code], ['NAMA CUSTOMER', (r) => r.c.name], ['ALAMAT', (r) => r.c.address || ''], ['U/P', (r) => r.c.pic || ''],
      ['JUMLAH INVOICE', (r) => r.jumlah, 'rp'], ['PIUTANG', (r) => r.piutang, 'rp'], ['PEMBAYARAN', (r) => r.dibayar, 'rp'], ['PIUTANG AKHIR', (r) => r.akhir, 'rp'],
    ], perCustomer),
    sheetKasBank(payments, 'TOTAL PENERIMAAN'),
  ]
}
