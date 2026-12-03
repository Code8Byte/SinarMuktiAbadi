import { db, insert, update, remove, find, nextId } from './db'
import { computePaymentStatus, outstanding, sumPayments } from '@/shared/utils/payment'
import { addDaysIso, tempoHari } from './rekap'
import { features } from '@/config/company'

export const PPN_RATE = 0.11

export function supplierOf(invoice) {
  return db.suppliers.find((s) => s.id === invoice?.supplierId) || null
}

export function paymentsOf(invoiceId) {
  return db.purchasePayments.filter((p) => p.purchaseInvoiceId === Number(invoiceId))
}

export function itemsOf(invoiceId) {
  return db.items.filter((i) => i.purchaseInvoiceId === Number(invoiceId))
}

export function invoiceSummary(invoice) {
  const paid = sumPayments(paymentsOf(invoice.id))
  return {
    paid,
    outstanding: outstanding(invoice.total, paid),
    status: computePaymentStatus(invoice.total, paid),
  }
}

// Langkah berikutnya satu nota: isi barang dulu (nilai nota = jumlah barang), lalu bayar.
// Barang hanya diwajibkan bila fitur barang aktif.
export function tahapNota(inv, summary = invoiceSummary(inv)) {
  const itemTotal = jumlahBarang(inv.id)
  const next = features.inventoryItems && !itemsOf(inv.id).length ? 'barang' : summary.outstanding > 0 ? 'bayar' : 'selesai'
  return { itemTotal, next }
}

export function purchaseInvoiceRows() {
  return db.purchaseInvoices.map((inv) => {
    const s = invoiceSummary(inv)
    return {
      ...inv,
      tempoDays: inv.tempoDays ?? tempoHari(inv.invoiceDate, inv.dueDate),
      supplierName: supplierOf(inv)?.name || '-',
      itemCount: itemsOf(inv.id).length,
      ...s,
      ...tahapNota(inv, s),
    }
  })
}

// Sheet SUPPLIER di Excel customer: jumlah invoice, hutang, pembayaran, hutang akhir.
export function hutangPerSupplier() {
  const rows = purchaseInvoiceRows()
  return db.suppliers.map((s) => {
    const mine = rows.filter((r) => r.supplierId === s.id)
    const total = mine.reduce((a, r) => a + r.total, 0)
    const paid = mine.reduce((a, r) => a + r.paid, 0)
    const belum = mine.filter((r) => r.outstanding > 0)
    const jt = belum.map((r) => r.dueDate).filter(Boolean).sort()[0] || ''
    return { ...s, invoiceCount: mine.length, total, paid, outstanding: total - paid, openCount: belum.length, nextDue: jt, invoices: mine }
  })
}

export function saveSupplier(payload, id) {
  if (id) return update('suppliers', id, payload)
  const code = 'SUP-' + String(nextId('suppliers')).padStart(3, '0')
  return insert('suppliers', { code, ...payload })
}

export function deleteSupplier(id) {
  if (db.purchaseInvoices.some((i) => i.supplierId === Number(id))) {
    return { ok: false, message: 'Supplier tidak bisa dihapus karena sudah punya invoice.' }
  }
  remove('suppliers', id)
  return { ok: true }
}

export function computeTotals(dpp, ppnEnabled) {
  const base = Number(dpp || 0)
  const ppn = ppnEnabled ? Math.round(base * PPN_RATE) : 0
  return { dpp: base, ppn, total: base + ppn }
}

// Aturan 2026-11-11: PPN pembelian ikut supplier. Supplier lama tanpa penanda
// dianggap kena PPN supaya perilakunya tidak berubah.
export function supplierKenaPpn(supplier) {
  return supplier?.kenaPpn !== false
}

export function savePurchaseInvoice(payload, id) {
  // PPN tidak dipilih per invoice: ikut penanda supplier-nya.
  const ppnEnabled = supplierKenaPpn(find('suppliers', payload.supplierId))
  // Nilai nota = jumlah barang; nota baru mulai 0 (payload.dpp hanya untuk nota tanpa barang).
  const items = id ? itemsOf(id) : []
  const dpp = items.length ? jumlahBarang(id)
    : Number(payload.dpp ?? (id && find('purchaseInvoices', id)?.dpp) ?? 0)
  const totals = computeTotals(dpp, ppnEnabled)
  // Ikut Excel customer: tempo diisi dalam hari, jatuh tempo dihitung. 0 hari = cash.
  const tempoDays = Math.max(0, Math.round(Number(payload.tempoDays || 0)))
  const data = {
    ...payload, ppnEnabled, ...totals, tempoDays,
    paymentType: tempoDays > 0 ? 'tempo' : 'cash',
    dueDate: tempoDays > 0 ? addDaysIso(payload.invoiceDate, tempoDays) : '',
  }
  return id ? update('purchaseInvoices', id, data) : insert('purchaseInvoices', data)
}

export function deletePurchaseInvoice(id) {
  if (itemsOf(id).length) return { ok: false, message: 'Hapus barang pada invoice ini terlebih dahulu.' }
  if (paymentsOf(id).length) return { ok: false, message: 'Invoice sudah memiliki pembayaran.' }
  remove('purchaseInvoices', id)
  return { ok: true }
}

export function saveItem(payload, id) {
  const qty = Number(payload.qty || 0)
  const unitPrice = Number(payload.unitPrice || 0)
  const data = { ...payload, qty, unitPrice, subtotal: qty * unitPrice }
  const prevInv = id ? find('items', id)?.purchaseInvoiceId : null
  const saved = id ? update('items', id, data)
    : insert('items', { code: 'BRG-' + String(nextId('items')).padStart(3, '0'), qtyOut: 0, ...data })
  if (prevInv && prevInv !== saved.purchaseInvoiceId) syncNotaTotal(prevInv)
  syncNotaTotal(saved.purchaseInvoiceId)
  return saved
}

// Simpan beberapa barang baru ke satu nota sekaligus. Ditolak bila nilai nota sesudahnya
// lebih kecil dari yang sudah dibayar (nota lama yang nilainya dulu diketik manual).
export function saveItems(invId, rows) {
  const inv = find('purchaseInvoices', invId)
  if (!inv) return { ok: false, message: 'Nota tidak ditemukan.' }
  const dpp = jumlahBarang(invId) + rows.reduce((a, r) => a + Number(r.qty || 0) * Number(r.unitPrice || 0), 0)
  if (melebihiBayar(inv, dpp)) {
    const dibayar = sumPayments(paymentsOf(invId))
    return { ok: false, message: `Nota sudah dibayar ${dibayar.toLocaleString('id-ID')}: isi semua barangnya sekaligus sampai nilainya tidak kurang dari itu.` }
  }
  rows.forEach((r) => saveItem({ ...r, purchaseInvoiceId: invId }))
  return { ok: true }
}

// Ubah nama/qty/harga barang yang sudah tersimpan. Tiap baris nota = lot sendiri, jadi
// ganti nama hanya mengubah lot ini (sisa stoknya pindah ke kelompok nama baru);
// SO/SJ lama tetap menunjuk itemId yang sama dan menyimpan teks deskripsinya sendiri.
export function updateItem(id, { qty, unitPrice, name }) {
  const item = find('items', id)
  if (!item) return { ok: false, message: 'Barang tidak ditemukan.' }
  name = String(name ?? item.name ?? '').trim()
  if (!name) return { ok: false, message: 'Nama barang wajib diisi.' }
  if (unitPrice === '' || unitPrice == null) return { ok: false, message: 'Isi harga satuan (boleh 0).' }
  qty = Number(qty); unitPrice = Number(unitPrice)
  if (!(qty > 0)) return { ok: false, message: 'Qty harus lebih dari nol.' }
  if (!(unitPrice >= 0)) return { ok: false, message: 'Harga tidak boleh negatif.' }
  if (qty < Number(item.qtyOut || 0)) return { ok: false, message: `Qty tidak boleh kurang dari yang sudah keluar (${item.qtyOut}).` }
  const inv = find('purchaseInvoices', item.purchaseInvoiceId)
  if (inv && melebihiBayar(inv, jumlahBarang(inv.id) - Number(item.subtotal || 0) + qty * unitPrice)) {
    return { ok: false, message: 'Tidak bisa disimpan: nilai nota jadi lebih kecil dari yang sudah dibayar.' }
  }
  saveItem({ qty, unitPrice, name }, id)
  return { ok: true }
}

function melebihiBayar(inv, dpp) {
  return sumPayments(paymentsOf(inv.id)) > computeTotals(dpp, inv.ppnEnabled).total
}

function jumlahBarang(invId) {
  return itemsOf(invId).reduce((a, i) => a + Number(i.subtotal || 0), 0)
}

// Nilai nota selalu = jumlah subtotal barangnya (+PPN bila supplier PKP).
export function syncNotaTotal(id) {
  const inv = find('purchaseInvoices', id)
  if (!inv) return
  const dpp = jumlahBarang(id)
  update('purchaseInvoices', id, computeTotals(dpp, inv.ppnEnabled))
}

export function deleteItem(id) {
  const item = find('items', id)
  if (!item) return { ok: false, message: 'Barang tidak ditemukan.' }
  const used = db.salesOrders.some((so) => so.lines.some((l) => l.itemId === Number(id)))
  if (used) return { ok: false, message: 'Barang sudah dipakai pada sales order.' }
  const inv = find('purchaseInvoices', item.purchaseInvoiceId)
  if (inv) {
    const sisaDpp = jumlahBarang(inv.id) - Number(item.subtotal || 0)
    if (melebihiBayar(inv, sisaDpp)) {
      return { ok: false, message: 'Barang tidak bisa dihapus: nota sudah dibayar melebihi sisa nilai.' }
    }
  }
  remove('items', id)
  if (inv) syncNotaTotal(inv.id)
  return { ok: true }
}

export function recordPurchasePayment(payload) {
  const invoice = find('purchaseInvoices', payload.purchaseInvoiceId)
  if (!invoice) return { ok: false, message: 'Invoice tidak ditemukan.' }
  const sisa = invoiceSummary(invoice).outstanding
  if (Number(payload.amount) <= 0) return { ok: false, message: 'Jumlah pembayaran harus lebih dari nol.' }
  if (Number(payload.amount) > sisa) return { ok: false, message: 'Jumlah pembayaran melebihi sisa hutang.' }
  if (!find('cashAccounts', payload.cashAccountId)) return { ok: false, message: 'Pilih dibayar dari kas/bank mana.' }
  insert('purchasePayments', { ...payload, purchaseInvoiceId: Number(payload.purchaseInvoiceId) })
  return { ok: true }
}

export function deletePurchasePayment(id) {
  remove('purchasePayments', id)
}

export function itemStock(item) {
  return Number(item.qty || 0) - Number(item.qtyOut || 0)
}

// Barang dicatat per nota (lot); lot bernama sama dihitung sebagai satu barang.
export const kunciNama = (item) => String(item?.name || '').trim().toLowerCase().replace(/\s+/g, ' ')

// Lot bernama sama, lot yang dipilih dulu lalu sisanya urut paling lama (FIFO).
export function lotSenama(item) {
  if (!item) return []
  const k = kunciNama(item)
  return [item, ...db.items.filter((i) => i.id !== item.id && kunciNama(i) === k).sort((a, b) => a.id - b.id)]
}

export function stokSenama(item) {
  return lotSenama(item).reduce((a, i) => a + itemStock(i), 0)
}

// Bagi qty keluar ke lot bernama sama; kelebihan tetap dibebankan ke lot pertama.
export function alokasiStok(item, qty) {
  const lots = lotSenama(item)
  const hasil = []
  let sisa = Number(qty)
  for (const lot of lots) {
    const ambil = Math.min(sisa, Math.max(itemStock(lot), 0))
    if (ambil > 0) { hasil.push({ itemId: lot.id, qty: ambil }); sisa -= ambil }
  }
  if (sisa > 0 && lots.length) {
    const ada = hasil.find((h) => h.itemId === lots[0].id)
    if (ada) ada.qty += sisa
    else hasil.unshift({ itemId: lots[0].id, qty: sisa })
  }
  return hasil
}

// Nama "hampir sama": angka harus sama persis nilainya (6.2 ≠ 6.5, 18.0 = 18),
// teks sisanya boleh beda paling banyak 2 huruf (salah ketik, spasi, tanda baca).
function bentukNama(nama) {
  const s = String(nama || '').toLowerCase()
  const angka = (s.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => parseFloat(n.replace(',', '.')))
  const teks = s.replace(/\d+(?:[.,]\d+)?/g, '#').replace(/[^a-z#]+/g, '')
  return { angka: angka.join('|'), teks }
}
function jarak(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}
export function namaMirip(a, b) {
  if (kunciNama({ name: a }) === kunciNama({ name: b })) return false
  const x = bentukNama(a); const y = bentukNama(b)
  return x.angka === y.angka && jarak(x.teks, y.teks) <= 2
}

// Daftar pasangan nama berbeda yang mirip, dari semua barang.
export function pasanganNamaMirip() {
  const nama = [...new Map(db.items.filter((i) => i.name).map((i) => [kunciNama(i), i.name])).values()]
  const hasil = []
  for (let i = 0; i < nama.length; i++) for (let j = i + 1; j < nama.length; j++) {
    if (namaMirip(nama[i], nama[j])) hasil.push([nama[i], nama[j]])
  }
  return hasil
}

// Samakan nama semua lot bernama `dari` menjadi `ke`. Dokumen SO/SJ lama tetap memakai teks aslinya.
export function samakanNama(dari, ke) {
  const k = kunciNama({ name: dari })
  db.items.filter((i) => kunciNama(i) === k).forEach((i) => update('items', i.id, { name: ke }))
}
