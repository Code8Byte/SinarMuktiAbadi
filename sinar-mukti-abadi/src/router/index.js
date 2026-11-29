import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/auth/authStore'
import { features, company } from '@/config/company'

const purchasingRoutes = [
  {
    path: 'pembelian/invoice',
    name: 'purchase-invoices',
    component: () => import('@/features/purchasing/PurchaseInvoiceListView.vue'),
    meta: { title: 'Pembelian', capabilities: ['purchase.invoice.manage'], feature: 'purchasing' },
  },
  {
    path: 'pembelian/invoice/:id',
    name: 'purchase-invoice-detail',
    component: () => import('@/features/purchasing/PurchaseInvoiceDetailView.vue'),
    meta: { title: 'Nota Supplier', capabilities: ['purchase.invoice.manage', 'purchase.payment.record'], feature: 'purchasing' },
  },
  {
    path: 'pembelian/input-barang',
    name: 'item-entry',
    // Input barang sekarang langsung di halaman nota supplier.
    redirect: { name: 'purchase-invoices' },
  },
  {
    path: 'pembelian/hutang',
    name: 'payables',
    component: () => import('@/features/purchasing/PayableListView.vue'),
    meta: { title: 'Hutang Supplier', capabilities: ['purchase.payment.record'], feature: 'purchasing' },
  },
  {
    path: 'master/supplier',
    name: 'suppliers',
    component: () => import('@/features/master/SupplierListView.vue'),
    meta: { title: 'Master Supplier', capabilities: ['supplier.manage'], feature: 'purchasing' },
  },
  {
    path: 'master/kas-bank',
    name: 'cash-accounts',
    component: () => import('@/features/master/CashAccountListView.vue'),
    meta: { title: 'Kas & Bank', capabilities: ['customer.manage'] },
  },
  {
    path: 'master/barang',
    name: 'items',
    component: () => import('@/features/master/ItemListView.vue'),
    meta: { title: 'Master Barang', capabilities: ['item.manage'], feature: 'inventoryItems' },
  },
  {
    path: 'laporan/pembelian',
    name: 'report-purchases',
    component: () => import('@/features/reports/PurchaseReportView.vue'),
    meta: { title: 'Rekap Pembelian', capabilities: ['report.view'], feature: 'purchasing' },
  },
  {
    path: 'laporan/barang',
    name: 'report-items',
    component: () => import('@/features/reports/ItemReportView.vue'),
    meta: { title: 'Rekap Barang', capabilities: ['report.view'], feature: 'inventoryItems' },
  },
  {
    path: 'laporan/hutang',
    name: 'report-payables',
    component: () => import('@/features/reports/PayableReportView.vue'),
    meta: { title: 'Rekap Hutang', capabilities: ['report.view'], feature: 'purchasing' },
  },
]

const appChildren = [
  { path: '', redirect: { name: 'dashboard' } },
  {
    path: 'akun',
    name: 'account',
    component: () => import('@/features/auth/AccountView.vue'),
    meta: { title: 'Akun Saya' },
  },
  {
    path: 'dashboard',
    name: 'dashboard',
    component: () => import('@/features/dashboard/DashboardHost.vue'),
    meta: { title: 'Dashboard' },
  },
  {
    path: 'master/customer',
    name: 'customers',
    component: () => import('@/features/master/CustomerListView.vue'),
    meta: { title: 'Master Customer', capabilities: ['customer.manage'] },
  },
  {
    path: 'master/pengguna',
    name: 'users',
    component: () => import('@/features/master/UserListView.vue'),
    meta: { title: 'Manajemen Pengguna', capabilities: ['user.manage'] },
  },
  {
    path: 'penjualan/sales-order',
    name: 'sales-orders',
    component: () => import('@/features/sales/SalesOrderListView.vue'),
    meta: { title: 'Sales Order', capabilities: ['so.view'] },
  },
  {
    path: 'penjualan/sales-order/baru',
    name: 'sales-order-create',
    component: () => import('@/features/sales/SalesOrderFormView.vue'),
    meta: { title: 'Buat Sales Order', capabilities: ['so.create'] },
  },
  {
    path: 'penjualan/sales-order/:id/ubah',
    name: 'sales-order-edit',
    component: () => import('@/features/sales/SalesOrderFormView.vue'),
    meta: { title: 'Ubah Sales Order', capabilities: ['so.edit'] },
  },
  {
    path: 'penjualan/sales-order/:id',
    name: 'sales-order-detail',
    component: () => import('@/features/sales/SalesOrderDetailView.vue'),
    meta: { title: 'Detail Sales Order', capabilities: ['so.view'] },
  },
  {
    path: 'penjualan/surat-jalan',
    name: 'delivery-notes',
    component: () => import('@/features/sales/DeliveryNoteListView.vue'),
    meta: { title: 'Surat Jalan', capabilities: ['sj.manage'] },
  },
  {
    path: 'penjualan/surat-jalan/:id',
    name: 'delivery-note-detail',
    component: () => import('@/features/sales/DeliveryNoteDetailView.vue'),
    meta: { title: 'Cetak Surat Jalan', capabilities: ['sj.manage'] },
  },
  {
    path: 'penjualan/invoice',
    name: 'sales-invoices',
    component: () => import('@/features/sales/SalesInvoiceListView.vue'),
    meta: { title: 'Invoice Penjualan', capabilities: ['invoice.view'] },
  },
  {
    path: 'penjualan/invoice/:id',
    name: 'sales-invoice-detail',
    component: () => import('@/features/sales/SalesInvoiceDetailView.vue'),
    meta: { title: 'Detail Invoice', capabilities: ['invoice.view'] },
  },
  {
    path: 'penjualan/piutang',
    name: 'receivables',
    component: () => import('@/features/sales/ReceivableListView.vue'),
    meta: { title: 'Piutang Customer', capabilities: ['receivable.record'] },
  },
  {
    path: 'penjualan/surat-tagihan',
    name: 'billing-letters',
    component: () => import('@/features/sales/BillingLetterListView.vue'),
    meta: { title: 'Surat Tagihan', capabilities: ['billing.manage'] },
  },
  {
    path: 'penjualan/surat-tagihan/:id',
    name: 'billing-letter-detail',
    component: () => import('@/features/sales/BillingLetterDetailView.vue'),
    meta: { title: 'Cetak Surat Tagihan', capabilities: ['billing.manage'] },
  },
  {
    path: 'laporan/penjualan',
    name: 'report-sales',
    component: () => import('@/features/reports/SalesReportView.vue'),
    meta: { title: 'Rekap Penjualan', capabilities: ['report.view'] },
  },
  {
    path: 'laporan/piutang',
    name: 'report-receivables',
    component: () => import('@/features/reports/ReceivableReportView.vue'),
    meta: { title: 'Rekap Piutang', capabilities: ['report.view'] },
  },
  {
    path: '403',
    name: 'forbidden',
    component: () => import('@/features/system/ForbiddenView.vue'),
    meta: { title: 'Akses Ditolak' },
  },
]

if (features.purchasing) appChildren.push(...purchasingRoutes)

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    {
      path: '/masuk',
      component: () => import('@/layouts/AuthLayout.vue'),
      children: [
        { path: '', name: 'login', component: () => import('@/features/auth/LoginView.vue'), meta: { public: true } },
      ],
    },
    {
      path: '/',
      component: () => import('@/layouts/AppLayout.vue'),
      children: appChildren,
    },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/features/system/NotFoundView.vue') },
  ],
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  if (to.meta.public) {
    return auth.isLoggedIn ? { name: 'dashboard' } : true
  }
  if (to.name === 'not-found') return true
  if (!auth.isLoggedIn) return { name: 'login', query: { redirect: to.fullPath } }
  if (to.meta.feature && !features[to.meta.feature]) return { name: 'forbidden' }
  if (to.meta.capabilities && !auth.canAny(to.meta.capabilities)) return { name: 'forbidden' }
  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · ${company.shortName}` : company.name
})

export default router
