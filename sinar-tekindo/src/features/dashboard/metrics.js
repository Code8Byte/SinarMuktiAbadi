import { computed } from 'vue'
import { db } from '@/services/db'
import { purchaseInvoiceRows, itemStock } from '@/services/purchasing'
import { customerOf, lineRemaining, marginSummary, salesInvoiceRows, soProgress, soTotal } from '@/services/sales'
import { features } from '@/config/company'

export function useMetrics() {
  const purchases = computed(() => (features.purchasing ? purchaseInvoiceRows() : []))
  const invoices = computed(() => salesInvoiceRows())

  return {
    purchases,
    invoices,
    totalPurchase: computed(() => purchases.value.reduce((a, r) => a + r.total, 0)),
    totalPayable: computed(() => purchases.value.reduce((a, r) => a + r.outstanding, 0)),
    unpaidPurchaseCount: computed(() => purchases.value.filter((r) => r.status !== 'lunas').length),
    totalSales: computed(() => invoices.value.reduce((a, r) => a + r.total, 0)),
    totalReceivable: computed(() => invoices.value.reduce((a, r) => a + r.outstanding, 0)),
    unpaidInvoices: computed(() => invoices.value.filter((r) => r.status !== 'lunas')),
    openOrders: computed(() => db.salesOrders.filter((so) => so.status === 'open')),
    openOrderValue: computed(() => db.salesOrders.filter((so) => so.status === 'open').reduce((a, so) => a + soTotal(so), 0)),
    customerCount: computed(() => db.customers.length),
    supplierCount: computed(() => db.suppliers.length),
    itemCount: computed(() => db.items.length),
    stockValue: computed(() => db.items.reduce((a, i) => a + itemStock(i) * Number(i.unitPrice || 0), 0)),
    deliveryCount: computed(() => db.deliveryNotes.length),
    margin: computed(() => marginSummary()),
    marginHint: computed(() => {
      const s = marginSummary()
      const pct = s.percent.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '% dari penjualan'
      return s.missingCost ? `${pct} · ${s.missingCost} baris tanpa modal` : pct
    }),
    overdueInvoices: computed(() => {
      const now = new Date().toISOString().slice(0, 10)
      return invoices.value.filter((r) => r.status !== 'lunas' && r.paymentType === 'tempo' && r.dueDate && r.dueDate < now)
    }),
    // Belum lunas tapi belum lewat jatuh tempo (yang sudah lewat masuk overdueInvoices).
    dueSoonInvoices: computed(() => {
      const now = new Date().toISOString().slice(0, 10)
      return invoices.value.filter(
        (r) => r.status !== 'lunas' && !(r.paymentType === 'tempo' && r.dueDate && r.dueDate < now),
      )
    }),
    // SO open yang barangnya belum terkirim semua.
    unfulfilledOrders: computed(() =>
      db.salesOrders
        .filter((so) => so.status === 'open' && so.lines.some((l) => lineRemaining(l) > 0))
        .map((so) => ({
          ...so,
          customerName: customerOf(so)?.name || '-',
          nilai: soTotal(so),
          percent: soProgress(so).percent,
          sisaQty: so.lines.reduce((a, l) => a + lineRemaining(l), 0),
        })),
    ),
  }
}
