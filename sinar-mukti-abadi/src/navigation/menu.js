import { features } from '@/config/company'

export const MENU = [
  {
    title: 'Beranda',
    to: { name: 'dashboard' },
  },
  {
    title: 'Penjualan',
    items: [
      { label: 'Sales Order', to: { name: 'sales-orders' }, capability: 'so.view' },
      { label: 'Surat Jalan', to: { name: 'delivery-notes' }, capability: 'sj.manage' },
      { label: 'Invoice', to: { name: 'sales-invoices' }, capability: 'invoice.view' },
      { label: 'Piutang', to: { name: 'receivables' }, capability: 'receivable.record' },
      { label: 'Surat Tagihan', to: { name: 'billing-letters' }, capability: 'billing.manage' },
    ],
  },
  {
    title: 'Pembelian',
    feature: 'purchasing',
    items: [
      { label: 'Invoice Supplier', to: { name: 'purchase-invoices' }, capability: 'purchase.invoice.manage' },
      { label: 'Input Barang', to: { name: 'item-entry' }, capability: 'item.manage', feature: 'inventoryItems' },
      { label: 'Hutang', to: { name: 'payables' }, capability: 'purchase.payment.record' },
    ],
  },
  {
    title: 'Data',
    items: [
      { label: 'Customer', to: { name: 'customers' }, capability: 'customer.manage' },
      { label: 'Supplier', to: { name: 'suppliers' }, capability: 'supplier.manage', feature: 'purchasing' },
      { label: 'Barang', to: { name: 'items' }, capability: 'item.manage', feature: 'inventoryItems' },
      { label: 'Pengguna', to: { name: 'users' }, capability: 'user.manage' },
    ],
  },
  {
    title: 'Laporan',
    capability: 'report.view',
    items: [
      { label: 'Rekap Penjualan', to: { name: 'report-sales' } },
      { label: 'Rekap Piutang', to: { name: 'report-receivables' } },
      { label: 'Rekap Pembelian', to: { name: 'report-purchases' }, feature: 'purchasing' },
      { label: 'Rekap Hutang', to: { name: 'report-payables' }, feature: 'purchasing' },
      { label: 'Rekap Barang', to: { name: 'report-items' }, feature: 'inventoryItems' },
    ],
  },
]

export function buildMenu(auth) {
  return MENU.map((group) => {
    if (group.feature && !features[group.feature]) return null
    if (group.capability && !auth.can(group.capability)) return null
    if (!group.items) return group
    const items = group.items.filter((item) => {
      if (item.feature && !features[item.feature]) return false
      const cap = item.capability || group.capability
      return !cap || auth.can(cap)
    })
    return items.length ? { ...group, items } : null
  }).filter(Boolean)
}
