// Self-check alur penjualan: nomor surat jalan bertahap + aturan status close.
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
const { db } = await import('./src/services/db.js')
const S = await import('./src/services/sales.js')
const { features } = await import('./src/config/company.js')

const ok = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1 } else console.log('ok  -', msg) }

// Data awal kosong, jadi buat customer sendiri dulu.
const cust = S.saveCustomer({ name: 'PT Coba Alur', address: 'Klaten', phone: '-', pic: 'Bp Test', npwp: '-' })
ok(Boolean(cust.id), 'customer dibuat: ' + cust.code)

// SO baru, 2 baris
const made = S.saveSalesOrder({
  customerId: cust.id, orderDate: '2026-01-02', poNo: '', note: '',
  lines: [
    { description: 'Mata Bor 5mm', unit: 'pcs', qty: 4, unitPrice: 30000 },
    { description: 'Mata Bor 6mm', unit: 'pcs', qty: 2, unitPrice: 40000 },
  ],
})
ok(made.ok, 'SO dengan 2 baris tersimpan')
const so = made.row
ok(so.lines.length === 2, 'kedua baris ikut tersimpan')
ok(so.status === 'open', 'SO baru = open')

// Kirim bertahap
const sjA = S.createDeliveryNote({ salesOrderId: so.id, deliveredAt: '2026-01-02', lines: [{ salesOrderLineId: so.lines[0].id, qty: 2 }] })
ok(sjA.ok && /A\/SJ\//.test(sjA.row.sjNo), 'surat jalan pertama bersuffix A: ' + sjA.row.sjNo)
const sjB = S.createDeliveryNote({ salesOrderId: so.id, deliveredAt: '2026-01-03', lines: [{ salesOrderLineId: so.lines[0].id, qty: 2 }, { salesOrderLineId: so.lines[1].id, qty: 2 }] })
ok(sjB.ok && /B\/SJ\//.test(sjB.row.sjNo), 'surat jalan kedua bersuffix B: ' + sjB.row.sjNo)
ok(S.createDeliveryNote({ salesOrderId: so.id, deliveredAt: '2026-01-04', lines: [{ salesOrderLineId: so.lines[0].id, qty: 1 }] }).ok === false, 'kirim melebihi sisa ditolak')

// Terkirim penuh tapi belum diinvoice -> tetap open
ok(so.status === 'open', 'surat jalan lengkap tapi belum ada invoice = masih open')

// Edit setelah terkirim: qty tidak boleh di bawah yang sudah dikirim
const kurangi = S.saveSalesOrder({ ...so, lines: so.lines.map((l) => ({ ...l, qty: 1 })) }, so.id)
ok(!kurangi.ok, 'qty tidak bisa diturunkan di bawah qty terkirim')

// Invoice semua surat jalan -> masih open karena belum dibayar
const inv = S.saveSalesInvoice({ customerId: cust.id, salesOrderId: so.id, invoiceDate: '2026-01-04', paymentType: 'tempo', dueDate: '2026-02-03', ppnEnabled: true, deliveryNoteIds: [sjA.row.id, sjB.row.id] })
ok(inv.ok, 'invoice dibuat: ' + inv.row.invoiceNo)
// PPN tidak bisa dipilih per invoice lagi: ikut setting perusahaan.
const ppnSeharusnya = features.ppn ? Math.round(inv.row.dpp * 0.11) : 0
ok(inv.row.ppn === ppnSeharusnya, `PPN otomatis ${features.ppn ? '11%' : 'nol (non-PPN)'}: ${inv.row.ppn}`)
ok(inv.row.total === inv.row.dpp + ppnSeharusnya, 'total = DPP + PPN')
// walau dipaksa non-PPN dari payload, tetap ikut setting perusahaan
const paksa = S.saveSalesInvoice({ ...inv.row, ppnEnabled: false }, inv.row.id)
ok(paksa.row.ppn === ppnSeharusnya, 'ppnEnabled:false dari payload diabaikan')
ok(so.status === 'open', 'sudah diinvoice tapi belum dibayar = masih open')

// Bayar sebagian -> masih open
ok(S.recordReceivablePayment({ salesInvoiceId: inv.row.id, paidAt: '2026-01-05', amount: 100000, method: 'transfer' }).ok, 'bayar sebagian')
ok(so.status === 'open', 'DP sebagian = masih open')

// Lunas -> close
const sisa = S.salesInvoiceSummary(inv.row).outstanding
ok(S.recordReceivablePayment({ salesInvoiceId: inv.row.id, paidAt: '2026-01-06', amount: sisa, method: 'transfer' }).ok, 'pelunasan')
ok(so.status === 'close', 'invoice lunas = SO close')

// Hapus pembayaran -> balik open
S.deleteReceivablePayment(db.receivablePayments.at(-1).id)
ok(so.status === 'open', 'pembayaran dihapus = SO balik open')
