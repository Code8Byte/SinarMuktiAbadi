import { company } from '@/config/company'

// Data awal kosong: hanya dua akun login, supaya alur dicoba dari nol.
// Customer, barang, SO, surat jalan, invoice dan pembayaran diisi sendiri lewat aplikasi.
export function buildSeed() {
  return {
    users: [
      { id: 1, name: 'Administrator', email: 'admin@' + company.code + '.id', username: 'admin', password: 'admin123', role: 'admin', isActive: true },
      { id: 2, name: 'Pemilik', email: 'owner@' + company.code + '.id', username: 'owner', password: 'owner123', role: 'owner', isActive: true },
    ],
    customers: [],
    suppliers: [],
    purchaseInvoices: [],
    items: [],
    purchasePayments: [],
    salesOrders: [],
    deliveryNotes: [],
    salesInvoices: [],
    receivablePayments: [],
    billingLetters: [],
    counters: {},
  }
}
