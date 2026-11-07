import { db, insert, update, remove, find, nextId } from './db'
import { computePaymentStatus, outstanding, sumPayments } from '@/shared/utils/payment'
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

export function purchaseInvoiceRows() {
  return db.purchaseInvoices.map((inv) => {
    const s = invoiceSummary(inv)
    return {
      ...inv,
      supplierName: supplierOf(inv)?.name || '-',
      itemCount: itemsOf(inv.id).length,
      ...s,
    }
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

export function savePurchaseInvoice(payload, id) {
  // PPN tidak lagi bisa dipilih per invoice: ikut setting perusahaan.
  const totals = computeTotals(payload.dpp, features.ppn)
  const data = { ...payload, ppnEnabled: features.ppn, ...totals }
  if (payload.paymentType === 'cash') data.dueDate = ''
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
  if (id) return update('items', id, data)
  const code = 'BRG-' + String(nextId('items')).padStart(3, '0')
  return insert('items', { code, qtyOut: 0, ...data })
}

export function deleteItem(id) {
  const item = find('items', id)
  if (!item) return { ok: false, message: 'Barang tidak ditemukan.' }
  const used = db.salesOrders.some((so) => so.lines.some((l) => l.itemId === Number(id)))
  if (used) return { ok: false, message: 'Barang sudah dipakai pada sales order.' }
  remove('items', id)
  return { ok: true }
}

export function recordPurchasePayment(payload) {
  const invoice = find('purchaseInvoices', payload.purchaseInvoiceId)
  if (!invoice) return { ok: false, message: 'Invoice tidak ditemukan.' }
  const sisa = invoiceSummary(invoice).outstanding
  if (Number(payload.amount) <= 0) return { ok: false, message: 'Jumlah pembayaran harus lebih dari nol.' }
  if (Number(payload.amount) > sisa) return { ok: false, message: 'Jumlah pembayaran melebihi sisa hutang.' }
  insert('purchasePayments', { ...payload, purchaseInvoiceId: Number(payload.purchaseInvoiceId) })
  return { ok: true }
}

export function deletePurchasePayment(id) {
  remove('purchasePayments', id)
}

export function itemStock(item) {
  return Number(item.qty || 0) - Number(item.qtyOut || 0)
}
