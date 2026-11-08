import { db, insert, update, remove, find, nextCounter, nextId } from './db'
import { docNumber, padNumber, tahapLabel } from './numbering'
import { computePaymentStatus, outstanding, sumPayments } from '@/shared/utils/payment'
import { company, features } from '@/config/company'
import { PPN_RATE, computeTotals } from './purchasing'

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
    return { ok: false, message: 'Belum ada barang hasil Input Barang. Sales Order belum bisa dibuat.' }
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
  if (!lines.length) return { ok: false, message: 'Minimal satu baris barang.' }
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
  const terkirim = (so.lines || []).every((l) => lineRemaining(l) <= 0)
  const invoices = salesInvoicesOfSo(so.id)
  const tertagih = terkirim && invoices.length > 0 && !uninvoicedDeliveryNotes(so.id).length
  const sisa = invoices.reduce((a, inv) => a + salesInvoiceSummary(inv).outstanding, 0)
  return {
    terkirim,
    tertagih,
    invoiceCount: invoices.length,
    ditagih: invoices.reduce((a, inv) => a + Number(inv.total || 0), 0),
    sisa,
    lunas: tertagih && sisa <= 0,
  }
}

// Close hanya kalau sudah dikirim penuh, sudah diinvoice semua, dan invoice-nya lunas.
// Surat jalan lengkap saja belum cukup.
export function syncSoStatus(soId) {
  const so = find('salesOrders', soId)
  if (!so || so.status === 'cancel') return
  update('salesOrders', soId, { status: soBilling(so).lunas ? 'close' : 'open' })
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
    vehicle: payload.vehicle || '',
    note: payload.note || '',
    lines: lines.map((l) => ({ salesOrderLineId: Number(l.salesOrderLineId), qty: Number(l.qty) })),
  })
  lines.forEach((l) => {
    const soLine = so.lines.find((x) => x.id === Number(l.salesOrderLineId))
    soLine.qtyDelivered = Number(soLine.qtyDelivered || 0) + Number(l.qty)
    if (soLine.itemId) {
      const item = find('items', soLine.itemId)
      if (item) item.qtyOut = Number(item.qtyOut || 0) + Number(l.qty)
    }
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
      if (soLine.itemId) {
        const item = find('items', soLine.itemId)
        if (item) item.qtyOut = Math.max(Number(item.qtyOut || 0) - Number(l.qty), 0)
      }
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
  const invoiced = new Set(db.salesInvoices.flatMap((inv) => inv.deliveryNoteIds || []))
  return deliveryNotesOfSo(soId).filter((sj) => !invoiced.has(sj.id))
}

/* ---------------- Invoice Penjualan ---------------- */

export function saveSalesInvoice(payload, id) {
  const ids = (payload.deliveryNoteIds || []).map(Number)
  if (!ids.length) return { ok: false, message: 'Pilih minimal satu surat jalan.' }
  const dpp = ids.reduce((acc, sjId) => acc + deliveryNoteValue(find('deliveryNotes', sjId)), 0)
  const totals = computeTotals(dpp, features.ppn)
  const data = {
    ...payload,
    deliveryNoteIds: ids,
    ppnEnabled: features.ppn,
    ...totals,
  }
  if (data.paymentType === 'cash') data.dueDate = ''
  if (id) {
    update('salesInvoices', id, data)
    const row = find('salesInvoices', id)
    syncSoStatus(row.salesOrderId)
    return { ok: true, row }
  }
  const so = find('salesOrders', payload.salesOrderId)
  const earlier = db.salesInvoices.filter((inv) => inv.salesOrderId === so?.id).length
  const invoiceNo = docNumber(soSeqOf(so), 'NS', payload.invoiceDate, earlier ? tahapLabel(earlier + 1) : '')
  const row = insert('salesInvoices', { invoiceNo, ...data })
  if (so) syncSoStatus(so.id)
  return { ok: true, row }
}

export function deleteSalesInvoice(id) {
  if (receivablePaymentsOf(id).length) return { ok: false, message: 'Invoice sudah memiliki pembayaran.' }
  const soId = find('salesInvoices', id)?.salesOrderId
  remove('salesInvoices', id)
  if (soId) syncSoStatus(soId)
  return { ok: true }
}

// Mutator tersendiri: saveSalesInvoice menghitung ulang total dari surat jalannya,
// dan itu berlebihan hanya untuk mengubah satu penanda. Jangan sentuh dpp/ppn/total.
export function setFakturStatus(invoiceId, status) {
  const invoice = find('salesInvoices', invoiceId)
  if (!invoice) return { ok: false, message: 'Invoice tidak ditemukan.' }
  if (!features.fakturStatuses.includes(status)) {
    return { ok: false, message: `Status faktur "${status}" tidak dikenal.` }
  }
  update('salesInvoices', invoiceId, { fakturStatus: status })
  return { ok: true }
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
  insert('receivablePayments', { ...payload, salesInvoiceId: Number(payload.salesInvoiceId) })
  syncSoStatus(invoice.salesOrderId)
  return { ok: true }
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
        const unitCost = lineUnitCost(soLine)
        if (!unitCost) {
          missingCost += 1
          return
        }
        revenue += Number(l.qty) * Number(soLine.unitPrice || 0)
        cost += Number(l.qty) * unitCost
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
      daftarInvoiceKunci((l.invoices || []).map((r) => r.salesInvoiceId)) === kunci,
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
    (l.invoices || []).some((r) => r.salesInvoiceId === Number(invoiceId)),
  )
}

export function deleteBillingLetter(id) {
  remove('billingLetters', id)
}
