import { db, insert, update, remove, find, nextCounter, nextId } from './db'
import { docNumber, padNumber, tahapLabel } from './numbering'
import { computePaymentStatus, outstanding, sumPayments } from '@/shared/utils/payment'
import { addDays, today, rupiah } from '@/shared/utils/format'
import { company, features } from '@/config/company'
import { PPN_RATE, computeTotals, alokasiStok } from './purchasing'

export { PPN_RATE, computeTotals }

export function customerOf(row) {
  return db.customers.find((c) => c.id === row?.customerId) || null
}

export function saveCustomer(payload, id) {
  if (id) return update('customers', id, payload)
  const code = company.shortName + '-' + String(nextId('customers')).padStart(3, '0')
  return insert('customers', { code, ...payload })
}

export function deleteCustomer(id) {
  if (db.salesOrders.some((so) => so.customerId === Number(id))) {
    return { ok: false, message: 'Customer tidak bisa dihapus karena sudah punya sales order.' }
  }
  remove('customers', id)
  return { ok: true }
}

/* ---------------- Sales Order ---------------- */

export function soTotal(so) {
  return (so.lines || []).reduce((acc, l) => acc + Number(l.qty || 0) * Number(l.unitPrice || 0), 0)
}

// Surat jalan dan invoice memakai nomor SO-nya.
function soSeqOf(so) {
  return so?.soSeq || Number(String(so?.soNo).split('/').at(-1)) || 0
}

export function lineRemaining(line) {
  return Number(line.qty || 0) - Number(line.qtyDelivered || 0)
}

export function soProgress(so) {
  const total = (so.lines || []).reduce((a, l) => a + Number(l.qty || 0), 0)
  const done = (so.lines || []).reduce((a, l) => a + Number(l.qtyDelivered || 0), 0)
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 }
}

export function canCreateSo() {
  if (!features.inventoryItems) return { ok: true }
  if (!db.items.length) {
    return { ok: false, message: 'Belum ada barang. Catat barang di nota supplier (menu Pembelian) dulu; Sales Order belum bisa dibuat.' }
  }
  return { ok: true }
}

export function saveSalesOrder(payload, id) {
  let lastLineId = Math.max(0, ...(payload.lines || []).map((l) => Number(l.id) || 0))
  const lines = (payload.lines || []).map((l) => ({
    id: l.id || ++lastLineId,
    itemId: features.inventoryItems ? Number(l.itemId) || null : null,
    description: l.description,
    unit: l.unit,
    qty: Number(l.qty || 0),
    unitPrice: Number(l.unitPrice || 0),
    unitCost: Number(l.unitCost || 0),
    qtyDelivered: Number(l.qtyDelivered || 0),
  }))
  const salahTerms = validasiTerms(payload, lines)
  if (salahTerms) return { ok: false, message: salahTerms }
  const noDescription = lines.findIndex((l) => !l.description)
  if (noDescription >= 0) return { ok: false, message: `Baris ${noDescription + 1}: barang/deskripsi belum diisi.` }
  const noQty = lines.findIndex((l) => l.qty <= 0)
  if (noQty >= 0) return { ok: false, message: `Baris ${noQty + 1}: qty harus lebih dari 0.` }
  const data = { ...payload, lines }
  if (id) {
    const so = find('salesOrders', id)
    if (so.status !== 'open') return { ok: false, message: 'Sales Order yang sudah close/cancel tidak bisa diubah.' }
    if (salesInvoicesOfSo(id).length) return { ok: false, message: 'Sales Order sudah diinvoice, tidak bisa diubah.' }
    const kurang = so.lines.find((old) => {
      const next = lines.find((l) => l.id === old.id)
      return Number(old.qtyDelivered || 0) > 0 && (!next || next.qty < Number(old.qtyDelivered))
    })
    if (kurang) {
      return { ok: false, message: `Baris "${kurang.description}" sudah terkirim ${kurang.qtyDelivered}, qty tidak boleh kurang dari itu dan barisnya tidak bisa dihapus.` }
    }
    update('salesOrders', id, data)
    syncSoStatus(id)
    return { ok: true, row: find('salesOrders', id) }
  }
  const soSeq = nextCounter('SO')
  const row = insert('salesOrders', { soNo: padNumber(soSeq), soSeq, status: 'open', ...data })
  return { ok: true, row }
}

export function cancelSalesOrder(id) {
  const so = find('salesOrders', id)
  if (!so) return { ok: false, message: 'SO tidak ditemukan.' }
  if (deliveryNotesOfSo(id).length) return { ok: false, message: 'SO sudah punya surat jalan, tidak bisa dibatalkan.' }
  update('salesOrders', id, { status: 'cancel' })
  return { ok: true }
}

export function salesInvoicesOfSo(soId) {
  return db.salesInvoices.filter((inv) => inv.salesOrderId === Number(soId))
}

// Ringkasan penagihan satu SO: dipakai untuk status close dan tampilan detail.
export function soBilling(so) {
  const terkirim = (so.lines || []).length > 0 && so.lines.every((l) => lineRemaining(l) <= 0)
  const invoices = salesInvoicesOfSo(so.id)
  const tertagih = terkirim && invoices.length > 0 && !uninvoicedDeliveryNotes(so.id).length
  const sisa = invoices.reduce((a, inv) => a + salesInvoiceSummary(inv).outstanding, 0)
  return {
    terkirim,
    tertagih,
    invoiceCount: invoices.length,
    ditagih: invoices.reduce((a, inv) => a + Number(inv.total || 0), 0),
    sisa,
  }
}

// Aturan pemilik 2026-11-11 (revisi): Close/Open ditentukan tombol Sudah/Belum
// Faktur di SO, yang baru boleh ditekan setelah semua barang terkirim. Pembayaran
// TIDAK memengaruhi status SO; itu urusan soPaymentStatus.
export function syncSoStatus(soId) {
  const so = find('salesOrders', soId)
  if (!so || so.status === 'cancel') return
  // Data lama menyimpan faktur per invoice: turunkan sekali ke tingkat SO.
  if (features.ppn && !so.fakturStatus) {
    const invs = salesInvoicesOfSo(so.id)
    update('salesOrders', soId, { fakturStatus: invs.length && invs.every((i) => i.fakturStatus === 'sudah') ? 'sudah' : 'belum' })
  }
  const b = soBilling(so)
  // ST tanpa faktur: Close saat semua terkirim dan semua surat jalan sudah dinota.
  const status = (features.ppn ? so.fakturStatus === 'sudah' && b.terkirim : b.tertagih) ? 'close' : 'open'
  if (so.status !== status) update('salesOrders', soId, { status })
}

// Status faktur invoice mengikuti SO-nya (satu SO bisa beberapa invoice).
function fakturInvoiceDariSo(so) {
  if (!features.ppn) return 'tanpa'
  return so?.fakturStatus === 'sudah' ? 'sudah' : 'belum'
}

export function setSoFaktur(soId, status) {
  const so = find('salesOrders', soId)
  if (!so) return { ok: false, message: 'Sales Order tidak ditemukan.' }
  if (!features.ppn) return { ok: false, message: 'Tidak ada faktur untuk perusahaan ini.' }
  if (so.status === 'cancel') return { ok: false, message: 'Sales Order sudah dibatalkan.' }
  if (!['sudah', 'belum'].includes(status)) return { ok: false, message: `Status faktur "${status}" tidak dikenal.` }
  if (status === 'sudah' && !soBilling(so).terkirim) {
    return { ok: false, message: 'Tandai sudah faktur setelah semua barang dikirim lewat surat jalan.' }
  }
  update('salesOrders', soId, { fakturStatus: status })
  salesInvoicesOfSo(so.id).forEach((inv) => update('salesInvoices', inv.id, { fakturStatus: fakturInvoiceDariSo(so) }))
  syncSoStatus(so.id)
  return { ok: true }
}

// Data lama disimpan dengan aturan "Close = lunas"; dihitung ulang sekali saat muat.
export function syncAllSoStatus() {
  db.salesOrders.forEach((so) => syncSoStatus(so.id))
}

// Status pembayaran di samping status SO. Dihitung, tidak disimpan.
export function soPaymentStatus(so) {
  if (!so || so.status === 'cancel') return null
  const invoices = salesInvoicesOfSo(so.id)
  if (!invoices.length) return 'pending'
  const rangkum = invoices.map((inv) => salesInvoiceSummary(inv))
  if (rangkum.every((r) => r.outstanding <= 0)) return 'sudah_dibayar'
  return rangkum.some((r) => r.paid > 0) ? 'sebagian' : 'belum_bayar'
}

/* ---------------- Kesepakatan bayar (disepakati di SO) ---------------- */

export const PAYMENT_TERMS = {
  full: 'Full Payment',
  tempo: 'Tempo',
  dp: 'DP + Cicilan',
}

export function soTerms(so) {
  const kind = PAYMENT_TERMS[so?.paymentTerm] ? so.paymentTerm : 'full'
  return {
    kind,
    label: PAYMENT_TERMS[kind],
    tempoDays: Number(so?.tempoDays || 0),
    dpAmount: Number(so?.dpAmount || 0),
    cicilanCount: Math.max(Number(so?.cicilanCount || 1), 1),
  }
}

// Jadwal dipakai kalau ada DP, atau kalau cicilannya lebih dari sekali. Di luar itu
// invoice tetap lahir dari surat jalan seperti sebelumnya.
export function soPakaiJadwal(so) {
  const t = soTerms(so)
  return t.kind === 'dp' || (t.kind === 'tempo' && t.cicilanCount > 1)
}

// Satu langkah berikutnya per SO, untuk tombol utama di daftar SO.
// DP/cicilan: tagihan terbit dulu (DP biasanya dibayar sebelum barang dikirim).
export function soLangkah(so) {
  if (so.status === 'cancel') return 'batal'
  if (!(so.lines || []).length) return 'barang'
  const b = soBilling(so)
  if (soPakaiJadwal(so) && !b.invoiceCount) return 'jadwal'
  if (!b.terkirim) return 'kirim'
  if (!soPakaiJadwal(so) && uninvoicedDeliveryNotes(so.id).length) return 'nota'
  if (so.status !== 'close') return features.ppn ? 'faktur' : 'nota'
  if (b.sisa > 0) return 'bayar'
  return 'selesai'
}

function validasiTerms(payload, lines) {
  const kind = payload.paymentTerm || 'full'
  if (!PAYMENT_TERMS[kind]) return 'Kesepakatan bayar tidak dikenal.'
  if (kind === 'full') return null
  const hari = Number(payload.tempoDays || 0)
  const kali = Number(payload.cicilanCount || 0)
  if (hari <= 0) return 'Isi jatuh tempo berapa hari.'
  if (kali < 1) return 'Isi berapa kali cicilan (minimal 1).'
  if (kind === 'dp' && lines.length) {
    const nilai = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0)
    const dp = Number(payload.dpAmount || 0)
    if (dp <= 0) return 'Isi nominal DP.'
    if (dp >= nilai) return 'Nominal DP harus lebih kecil dari nilai Sales Order.'
  }
  return null
}

// Bagi rata tanpa kehilangan atau menambah rupiah: selisih pembulatan ditaruh di
// angsuran pertama, bukan dibiarkan hilang.
function bagiRata(total, bagian) {
  const dasar = Math.floor(total / bagian)
  const sisa = total - dasar * bagian
  return Array.from({ length: bagian }, (_, i) => (i === 0 ? dasar + sisa : dasar))
}

export function terbitkanJadwalTagihan(soId, { invoiceDate }) {
  const so = find('salesOrders', soId)
  if (!so) return { ok: false, message: 'Sales Order tidak ditemukan.' }
  if (so.status === 'cancel') return { ok: false, message: 'Sales Order sudah dibatalkan.' }
  if (!soPakaiJadwal(so)) {
    return { ok: false, message: 'Kesepakatan SO ini tidak memakai jadwal; invoice dibuat dari surat jalan.' }
  }
  if (!(so.lines || []).length) return { ok: false, message: 'Isi barang SO dulu.' }
  if (salesInvoicesOfSo(so.id).length) {
    return { ok: false, message: 'Jadwal tagihan SO ini sudah pernah diterbitkan.' }
  }

  const t = soTerms(so)
  const nilai = soTotal(so)
  const tgl = invoiceDate || today()
  const bagian = []
  if (t.kind === 'dp') {
    bagian.push({ kind: 'dp', label: `DP atas SO ${so.soNo}`, nilai: t.dpAmount, hari: 0 })
  }
  bagiRata(nilai - (t.kind === 'dp' ? t.dpAmount : 0), t.cicilanCount).forEach((n, i) => {
    bagian.push({
      kind: 'cicilan',
      label: `Cicilan ${i + 1} / ${t.cicilanCount} atas SO ${so.soNo}`,
      nilai: n,
      hari: t.tempoDays * (i + 1),
    })
  })

  const rows = bagian.map((b, i) => {
    const totals = computeTotals(b.nilai, features.ppn)
    return insert('salesInvoices', {
      invoiceNo: docNumber(soSeqOf(so), 'NS', tgl, i ? tahapLabel(i + 1) : ''),
      customerId: so.customerId,
      salesOrderId: so.id,
      invoiceDate: tgl,
      fakturStatus: fakturInvoiceDariSo(so),
      fakturNo: '',
      paymentType: b.hari > 0 ? 'tempo' : 'cash',
      dueDate: b.hari > 0 ? addDays(tgl, b.hari) : '',
      deliveryNoteIds: [],
      scheduleKind: b.kind,
      scheduleLabel: b.label,
      ppnEnabled: features.ppn,
      ...totals,
      note: '',
    })
  })
  syncSoStatus(so.id)
  return { ok: true, rows }
}

/* ---------------- Surat Jalan ---------------- */

export function deliveryNotesOfSo(soId) {
  return db.deliveryNotes.filter((sj) => sj.salesOrderId === Number(soId))
}

export function createDeliveryNote(payload) {
  const so = find('salesOrders', payload.salesOrderId)
  if (!so) return { ok: false, message: 'Sales Order tidak ditemukan.' }
  if (so.status === 'cancel') return { ok: false, message: 'Sales Order sudah dibatalkan.' }
  const lines = (payload.lines || []).filter((l) => Number(l.qty) > 0)
  if (!lines.length) return { ok: false, message: 'Isi minimal satu qty kirim.' }
  for (const l of lines) {
    const soLine = so.lines.find((x) => x.id === Number(l.salesOrderLineId))
    if (!soLine) return { ok: false, message: 'Baris SO tidak valid.' }
    if (Number(l.qty) > lineRemaining(soLine)) {
      return { ok: false, message: 'Qty "' + soLine.description + '" melebihi sisa (' + lineRemaining(soLine) + ').' }
    }
  }
  const batchNo = Math.max(0, ...deliveryNotesOfSo(so.id).map((sj) => sj.batchNo)) + 1
  const row = insert('deliveryNotes', {
    sjNo: docNumber(soSeqOf(so), 'SJ', payload.deliveredAt, tahapLabel(batchNo)),
    salesOrderId: so.id,
    batchNo,
    deliveredAt: payload.deliveredAt,
    penerima: payload.penerima || '',
    note: payload.note || '',
    lines: lines.map((l) => {
      const soLine = so.lines.find((x) => x.id === Number(l.salesOrderLineId))
      const item = soLine.itemId ? find('items', soLine.itemId) : null
      // alokasi: lot mana saja yang dikurangi, supaya hapus SJ bisa mengembalikan persis.
      return { salesOrderLineId: soLine.id, qty: Number(l.qty), alokasi: item ? alokasiStok(item, l.qty) : [] }
    }),
  })
  row.lines.forEach((l) => {
    const soLine = so.lines.find((x) => x.id === l.salesOrderLineId)
    soLine.qtyDelivered = Number(soLine.qtyDelivered || 0) + l.qty
    l.alokasi.forEach((a) => {
      const item = find('items', a.itemId)
      if (item) item.qtyOut = Number(item.qtyOut || 0) + a.qty
    })
  })
  syncSoStatus(so.id)
  return { ok: true, row }
}

export function deleteDeliveryNote(id) {
  const sj = find('deliveryNotes', id)
  if (!sj) return { ok: false, message: 'Surat jalan tidak ditemukan.' }
  if (db.salesInvoices.some((inv) => (inv.deliveryNoteIds || []).includes(Number(id)))) {
    return { ok: false, message: 'Surat jalan sudah masuk invoice.' }
  }
  const so = find('salesOrders', sj.salesOrderId)
  sj.lines.forEach((l) => {
    const soLine = so?.lines.find((x) => x.id === l.salesOrderLineId)
    if (soLine) {
      soLine.qtyDelivered = Math.max(Number(soLine.qtyDelivered || 0) - Number(l.qty), 0)
      // SJ lama tanpa alokasi: seluruh qty dulu dibebankan ke lot baris SO.
      const alokasi = l.alokasi || (soLine.itemId ? [{ itemId: soLine.itemId, qty: Number(l.qty) }] : [])
      alokasi.forEach((a) => {
        const item = find('items', a.itemId)
        if (item) item.qtyOut = Math.max(Number(item.qtyOut || 0) - Number(a.qty), 0)
      })
    }
  })
  remove('deliveryNotes', id)
  if (so) syncSoStatus(so.id)
  return { ok: true }
}

export function deliveryNoteValue(sj) {
  const so = find('salesOrders', sj.salesOrderId)
  if (!so) return 0
  return sj.lines.reduce((acc, l) => {
    const soLine = so.lines.find((x) => x.id === l.salesOrderLineId)
    return acc + Number(l.qty) * Number(soLine?.unitPrice || 0)
  }, 0)
}

export function uninvoicedDeliveryNotes(soId) {
  // SO berjadwal (DP / tempo bercicilan) menagih dari jadwal, bukan dari surat
  // jalan, jadi surat jalannya memang tidak pernah menempel ke invoice. Tanpa
  // penjagaan ini SO itu tidak akan pernah bisa Close dan kartunya nyangkut
  // selamanya di kolom Perlu Diinvoice.
  if (soPakaiJadwal(find('salesOrders', soId))) return []
  const invoiced = new Set(db.salesInvoices.flatMap((inv) => inv.deliveryNoteIds || []))
  return deliveryNotesOfSo(soId).filter((sj) => !invoiced.has(sj.id))
}

/* ---------------- Invoice Penjualan ---------------- */

export function saveSalesInvoice(payload, id) {
  const ids = (payload.deliveryNoteIds || []).map(Number)
  if (!ids.length) return { ok: false, message: 'Pilih minimal satu surat jalan.' }
  const soTerkait = find('salesOrders', payload.salesOrderId) || (id ? find('salesOrders', find('salesInvoices', id)?.salesOrderId) : null)
  if (soTerkait && soPakaiJadwal(soTerkait)) {
    return { ok: false, message: 'SO ini memakai jadwal DP/cicilan. Tagihannya diterbitkan dari jadwal, bukan dari surat jalan.' }
  }
  const dpp = ids.reduce((acc, sjId) => acc + deliveryNoteValue(find('deliveryNotes', sjId)), 0)
  const totals = computeTotals(dpp, features.ppn)
  // Customer selalu dari SO: form bisa mengirim kosong (Number(null) = 0 ditolak FK MySQL).
  const data = { ...payload, customerId: soTerkait?.customerId ?? (Number(payload.customerId) || null), deliveryNoteIds: ids, ppnEnabled: features.ppn, ...totals }
  // Faktur ditandai di SO, bukan per invoice.
  if (soTerkait) data.fakturStatus = fakturInvoiceDariSo(soTerkait)
  if (soTerkait?.paymentTerm) {
    // Kesepakatan sudah dibuat di SO: jenis bayar dan jatuh tempo diturunkan dari
    // sana, bukan diisi ulang di form invoice.
    const t = soTerms(soTerkait)
    data.paymentType = t.kind === 'tempo' ? 'tempo' : 'cash'
    data.dueDate = t.kind === 'tempo' ? addDays(payload.invoiceDate || today(), t.tempoDays) : ''
  } else if (data.paymentType === 'cash') {
    // SO lama tanpa kesepakatan tersimpan: pertahankan perilaku sebelumnya.
    data.dueDate = ''
  }
  if (id) {
    update('salesInvoices', id, data)
    const row = find('salesInvoices', id)
    syncSoStatus(row.salesOrderId)
    return { ok: true, row }
  }
  const so = find('salesOrders', payload.salesOrderId)
  // Akhiran pertama yang belum dipakai (bukan jumlah invoice): nota yang dihapus tidak bikin nomor kembar.
  const dipakai = new Set(db.salesInvoices.filter((inv) => inv.salesOrderId === so?.id).map((inv) => String(inv.invoiceNo).split('/')[0]))
  let n = 1
  const awalan = (k) => docNumber(soSeqOf(so), 'NS', payload.invoiceDate, k > 1 ? tahapLabel(k) : '').split('/')[0]
  while (dipakai.has(awalan(n))) n++
  const invoiceNo = docNumber(soSeqOf(so), 'NS', payload.invoiceDate, n > 1 ? tahapLabel(n) : '')
  const row = insert('salesInvoices', { invoiceNo, ...data })
  if (so) syncSoStatus(so.id)
  return { ok: true, row }
}

export function deleteSalesInvoice(id) {
  const inv = find('salesInvoices', id)
  if (!inv) return { ok: false, message: 'Invoice tidak ditemukan.' }
  if (receivablePaymentsOf(id).length) return { ok: false, message: 'Invoice sudah memiliki pembayaran. Hapus pembayaran dulu.' }
  const soId = inv.salesOrderId
  billingLettersOfInvoice(inv.id).forEach((l) =>
    (l.invoices || []).forEach((r) => {
      if (!r.dibatalkan && r.salesInvoiceId === inv.id) r.dibatalkan = true
    }),
  )
  remove('salesInvoices', id)
  if (soId) syncSoStatus(soId)
  return { ok: true }
}

/* ---------------- Buka kembali SO (2026-11-11) ---------------- */
// Harga kadang berubah setelah SO jadi. Pemilik memilih: invoice SO beserta
// pembayaran dan status fakturnya dihapus otomatis setelah satu konfirmasi.
// Surat jalan dan stok TIDAK disentuh; surat tagihan tetap sebagai riwayat.

function cekBukaKembali(so) {
  if (!so) return 'Sales Order tidak ditemukan.'
  if (so.status === 'cancel') return 'Sales Order yang dibatalkan tidak bisa dibuka kembali.'
  if (!salesInvoicesOfSo(so.id).length) return 'SO ini belum punya invoice, jadi bisa langsung diubah.'
  return null
}

export function rincianBukaKembali(soId) {
  const invoices = salesInvoicesOfSo(soId)
  const ids = new Set(invoices.map((i) => i.id))
  return {
    invoices: invoices.map((i) => ({ invoiceNo: i.invoiceNo, total: i.total, fakturStatus: i.fakturStatus, fakturNo: i.fakturNo || '' })),
    payments: db.receivablePayments
      .filter((p) => ids.has(p.salesInvoiceId))
      .map((p) => ({ paidAt: p.paidAt, amount: Number(p.amount), bukti: Boolean(p.bukti), invoiceNo: find('salesInvoices', p.salesInvoiceId)?.invoiceNo })),
    letters: db.billingLetters
      .filter((l) => (l.invoices || []).some((r) => !r.dibatalkan && ids.has(r.salesInvoiceId)))
      .map((l) => l.letterNo),
  }
}

export function bukaKembaliSo(soId) {
  const so = find('salesOrders', soId)
  const salah = cekBukaKembali(so)
  if (salah) return { ok: false, message: salah }
  const ids = new Set(salesInvoicesOfSo(so.id).map((i) => i.id))
  const bayar = db.receivablePayments.filter((p) => ids.has(p.salesInvoiceId))
  bayar.forEach((p) => remove('receivablePayments', p.id))
  db.billingLetters.forEach((l) =>
    (l.invoices || []).forEach((r) => {
      if (!r.dibatalkan && ids.has(r.salesInvoiceId)) r.dibatalkan = true
    }),
  )
  ids.forEach((id) => remove('salesInvoices', id))
  update('salesOrders', so.id, { fakturStatus: 'belum' })
  syncSoStatus(so.id)
  return { ok: true, invoiceCount: ids.size, paymentCount: bayar.length }
}

export function receivablePaymentsOf(invoiceId) {
  return db.receivablePayments.filter((p) => p.salesInvoiceId === Number(invoiceId))
}

export function salesInvoiceSummary(invoice) {
  const paid = sumPayments(receivablePaymentsOf(invoice.id))
  return { paid, outstanding: outstanding(invoice.total, paid), status: computePaymentStatus(invoice.total, paid) }
}

export function salesInvoiceRows() {
  return db.salesInvoices.map((inv) => ({
    ...inv,
    customerName: customerOf(inv)?.name || '-',
    soNo: find('salesOrders', inv.salesOrderId)?.soNo || '-',
    soDate: find('salesOrders', inv.salesOrderId)?.orderDate || '',
    ...salesInvoiceSummary(inv),
  }))
}

export function recordReceivablePayment(payload) {
  const invoice = find('salesInvoices', payload.salesInvoiceId)
  if (!invoice) return { ok: false, message: 'Invoice tidak ditemukan.' }
  const sisa = salesInvoiceSummary(invoice).outstanding
  if (Number(payload.amount) <= 0) return { ok: false, message: 'Jumlah pembayaran harus lebih dari nol.' }
  if (Number(payload.amount) > sisa) return { ok: false, message: 'Jumlah pembayaran melebihi sisa piutang.' }
  // Lock payment (2026-11-11): uang yang kurang dari tagihan tidak bisa diinput.
  if (Number(payload.amount) < sisa) {
    return { ok: false, message: `Pembayaran harus pas sebesar sisa tagihan ${rupiah(sisa)}. Uang yang kurang tidak bisa dicatat.` }
  }
  insert('receivablePayments', { ...payload, salesInvoiceId: Number(payload.salesInvoiceId) })
  syncSoStatus(invoice.salesOrderId)
  return { ok: true }
}

// Customer sering bayar lebih awal, dan untuk SO berjadwal bisa melunasi beberapa
// cicilan sekaligus dengan satu transferan. Satu pembayaran dialokasikan ke invoice
// yang jatuh temponya paling dekat lebih dulu, supaya tagihan tertua bersih dulu.
// Tanpa ini admin harus mencatat per invoice dan nominal penuh akan ditolak.
// Invoice SO yang masih bersisa, jatuh tempo terdekat dulu; yang tanpa jatuh tempo
// (DP/cash) dianggap paling awal.
function tagihanBersisaSo(soId) {
  return salesInvoicesOfSo(soId)
    .map((inv) => ({ inv, sisa: salesInvoiceSummary(inv).outstanding }))
    .filter((x) => x.sisa > 0)
    .sort((a, b) => String(a.inv.dueDate || '').localeCompare(String(b.inv.dueDate || '')))
}

// Nominal yang boleh dibayar sekaligus: kumulatif sisa invoice utuh, berurutan.
export function nominalSahSo(soId) {
  let jalan = 0
  return tagihanBersisaSo(soId).map((x) => (jalan += x.sisa))
}

export function recordPaymentAcrossSo(soId, payload) {
  const so = find('salesOrders', soId)
  if (!so) return { ok: false, message: 'Sales Order tidak ditemukan.' }
  const jumlah = Number(payload.amount || 0)
  if (jumlah <= 0) return { ok: false, message: 'Jumlah pembayaran harus lebih dari nol.' }

  const belum = tagihanBersisaSo(soId)
  if (!belum.length) return { ok: false, message: 'Tidak ada tagihan yang masih bersisa pada SO ini.' }
  const sah = nominalSahSo(soId)
  const totalSisa = sah.at(-1)
  if (jumlah > totalSisa) {
    return { ok: false, message: `Jumlahnya melebihi total sisa tagihan SO ini (${rupiah(totalSisa)}).` }
  }
  // Lock payment: harus pas melunasi satu atau lebih tagihan utuh.
  if (!sah.includes(jumlah)) {
    const bawah = sah.filter((n) => n < jumlah).at(-1)
    const atas = sah.find((n) => n > jumlah)
    const pilihan = [bawah, atas].filter(Boolean).map(rupiah).join(' atau ')
    return { ok: false, message: `Pembayaran harus pas melunasi tagihan utuh. Nominal yang bisa diterima: ${pilihan}.` }
  }

  let tersisa = jumlah
  const alokasi = []
  for (const { inv, sisa } of belum) {
    if (tersisa <= 0) break
    const bagian = Math.min(sisa, tersisa)
    insert('receivablePayments', {
      ...payload,
      salesInvoiceId: inv.id,
      amount: bagian,
      note: payload.note || '',
    })
    alokasi.push({ salesInvoiceId: inv.id, invoiceNo: inv.invoiceNo, amount: bagian })
    tersisa -= bagian
  }
  syncSoStatus(soId)
  return { ok: true, alokasi }
}

export function deleteReceivablePayment(id) {
  const invoiceId = find('receivablePayments', id)?.salesInvoiceId
  remove('receivablePayments', id)
  const soId = invoiceId && find('salesInvoices', invoiceId)?.salesOrderId
  if (soId) syncSoStatus(soId)
}

/* ---------------- Margin ---------------- */

function lineUnitCost(soLine) {
  if (soLine.itemId) return Number(find('items', soLine.itemId)?.unitPrice || 0)
  return Number(soLine.unitCost || 0)
}

// Dihitung dari surat jalan yang sudah masuk invoice, sebelum PPN.
// Baris tanpa harga modal tidak dihitung agar margin tidak terlihat terlalu besar.
export function marginSummary() {
  let revenue = 0
  let cost = 0
  let missingCost = 0
  db.salesInvoices.forEach((inv) => {
    ;(inv.deliveryNoteIds || []).forEach((sjId) => {
      const sj = find('deliveryNotes', sjId)
      const so = sj && find('salesOrders', sj.salesOrderId)
      if (!so) return
      sj.lines.forEach((l) => {
        const soLine = so.lines.find((x) => x.id === l.salesOrderLineId)
        if (!soLine) return
        // Modal per lot asal stok (alokasi SJ); SJ lama tanpa alokasi pakai harga lot baris SO.
        const biaya = l.alokasi?.length
          ? l.alokasi.reduce((a, x) => a + Number(x.qty) * Number(find('items', x.itemId)?.unitPrice || 0), 0)
          : Number(l.qty) * lineUnitCost(soLine)
        if (!biaya) {
          missingCost += 1
          return
        }
        revenue += Number(l.qty) * Number(soLine.unitPrice || 0)
        cost += biaya
      })
    })
  })
  const margin = revenue - cost
  return { revenue, cost, margin, percent: revenue ? (margin / revenue) * 100 : 0, missingCost }
}

/* ---------------- Surat Tagihan ---------------- */

export function outstandingInvoicesOfCustomer(customerId) {
  return salesInvoiceRows().filter((inv) => inv.customerId === Number(customerId) && inv.status !== 'lunas')
}

const daftarInvoiceKunci = (ids) => [...ids].map(Number).sort((a, b) => a - b).join(',')

export function createBillingLetter(payload) {
  const invoices = (payload.invoiceIds || []).map(Number)
  if (!invoices.length) return { ok: false, message: 'Pilih minimal satu invoice.' }
  // Surat yang isinya sama persis (customer, tanggal surat, dan daftar invoice yang
  // sama) tidak perlu dibuat dua kali — itu cuma menggandakan nomor surat untuk
  // tagihan yang sama. Tanggal yang berbeda berarti penagihan ulang, dan itu boleh.
  const kunci = daftarInvoiceKunci(invoices)
  const kembar = db.billingLetters.find(
    (l) =>
      l.customerId === Number(payload.customerId) &&
      l.issuedAt === payload.issuedAt &&
      daftarInvoiceKunci((l.invoices || []).filter((r) => !r.dibatalkan).map((r) => r.salesInvoiceId)) === kunci,
  )
  if (kembar) {
    return {
      ok: false,
      message: `Surat tagihan ${kembar.letterNo} dengan isi dan tanggal yang sama sudah ada. Ubah tanggal suratnya kalau mau menagih lagi.`,
      row: kembar,
    }
  }
  const rows = invoices.map((id) => {
    const inv = find('salesInvoices', id)
    return {
      salesInvoiceId: id,
      invoiceNo: inv.invoiceNo,
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      total: inv.total,
      outstandingSnapshot: salesInvoiceSummary(inv).outstanding,
    }
  })
  // Nomor surat mengikuti kode customer: SMA-007 -> 007/INV-SP/SMA/X/26
  const customerSeq = Number(String(find('customers', payload.customerId)?.code).split('-').at(-1)) || 0
  const row = insert('billingLetters', {
    letterNo: docNumber(customerSeq, 'INV-SP', payload.issuedAt),
    customerId: Number(payload.customerId),
    issuedAt: payload.issuedAt,
    note: payload.note || '',
    invoices: rows,
    total: rows.reduce((a, r) => a + r.outstandingSnapshot, 0),
  })
  return { ok: true, row }
}

export function billingLettersOfInvoice(invoiceId) {
  return db.billingLetters.filter((l) =>
    // Baris dibatalkan bukan tautan hidup: nextId bisa memakai ulang id invoice yang dihapus.
    (l.invoices || []).some((r) => !r.dibatalkan && r.salesInvoiceId === Number(invoiceId)),
  )
}

export function deleteBillingLetter(id) {
  remove('billingLetters', id)
}
