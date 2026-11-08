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

/* ---------------- Papan kerja ---------------- */
const W = await import('./src/services/worklist.js')
const w = () => W.worklist()

const baris = (desc, qty, harga) => [{ description: desc, unit: 'pcs', qty, unitPrice: harga }]
const buatSo = (tgl, desc, qty, harga) =>
  S.saveSalesOrder({ customerId: cust.id, orderDate: tgl, poNo: '', note: '', lines: baris(desc, qty, harga) }).row
const kirim = (soRow, tgl, qty) =>
  S.createDeliveryNote({ salesOrderId: soRow.id, deliveredAt: tgl, lines: [{ salesOrderLineId: soRow.lines[0].id, qty }] }).row
const tagih = (soRow, tgl, jenis, jt, sjRow) =>
  S.saveSalesInvoice({ customerId: cust.id, salesOrderId: soRow.id, invoiceDate: tgl, paymentType: jenis, dueDate: jt, deliveryNoteIds: [sjRow.id] }).row

// SO kirim sebagian: masih ada sisa DAN surat jalannya belum diinvoice
const soSebagian = buatSo('2026-01-05', 'Mata Bor 8mm', 10, 60000)
kirim(soSebagian, '2026-01-06', 4)

// SO dibatalkan, masih ada sisa kirim
const soCancel = buatSo('2026-01-07', 'Mata Bor 9mm', 3, 70000)
S.cancelSalesOrder(soCancel.id)

// Invoice cash belum lunas (cash tidak punya jatuh tempo)
const soCash = buatSo('2026-01-08', 'Mata Bor 10mm', 2, 80000)
const invCash = tagih(soCash, '2026-01-08', 'cash', '', kirim(soCash, '2026-01-08', 2))

// Invoice tempo TANPA jatuh tempo (data lama/rusak)
const soTanpaJt = buatSo('2026-01-09', 'Mata Bor 11mm', 2, 90000)
const invTanpaJt = tagih(soTanpaJt, '2026-01-09', 'tempo', '', kirim(soTanpaJt, '2026-01-09', 2))

// SO lunas penuh -> close
const soLunas = buatSo('2026-01-10', 'Mata Bor 12mm', 1, 100000)
const invLunas = tagih(soLunas, '2026-01-10', 'cash', '', kirim(soLunas, '2026-01-10', 1))
S.recordReceivablePayment({ salesInvoiceId: invLunas.id, paidAt: '2026-01-10', amount: S.salesInvoiceSummary(invLunas).outstanding, method: 'cash' })
ok(soLunas.status === 'close', 'fixture: soLunas sudah close')

// Review Focus 1 — invoice cash belum lunas yang sudah ada surat tagihannya tetap muncul
ok(w().ditagih.some((c) => c.id === invCash.id), 'invoice cash belum lunas muncul di Perlu Ditagih')
S.createBillingLetter({ customerId: cust.id, issuedAt: '2026-01-10', invoiceIds: [invCash.id] })
ok(w().ditagih.some((c) => c.id === invCash.id), 'tetap muncul walau surat tagihan sudah dibuat')

// Review Focus 3 — tempo tanpa dueDate tidak dianggap telat
ok(!w().nunggak.some((c) => c.id === invTanpaJt.id), 'tempo tanpa jatuh tempo tidak masuk Nunggak')
ok(w().ditagih.some((c) => c.id === invTanpaJt.id), 'tempo tanpa jatuh tempo masuk Perlu Ditagih')

// Assert terpenting: tidak ada pekerjaan yang hilang
const adaSisa = S.salesInvoiceRows().filter((r) => r.outstanding > 0)
ok(adaSisa.length > 0, `fixture: ada ${adaSisa.length} invoice bersisa tagihan untuk diuji`)
ok(adaSisa.every((r) => w().ditagih.concat(w().nunggak).some((c) => c.id === r.id)),
   'setiap invoice yang masih ada sisa tagihan muncul di Perlu Ditagih atau Nunggak')
ok(!w().ditagih.some((a) => w().nunggak.some((b) => b.id === a.id)),
   'Perlu Ditagih dan Nunggak tidak memuat invoice yang sama')

// Satu SO di dua kolom pertama adalah perilaku YANG DIHARAPKAN
ok(w().dikirim.some((c) => c.id === soSebagian.id) && w().diinvoice.some((c) => c.id === soSebagian.id),
   'SO kirim-sebagian muncul di Perlu Dikirim dan Perlu Diinvoice sekaligus')

// Review Focus 2 dan 5
ok(!w().dikirim.some((c) => c.id === soCancel.id), 'SO cancel tidak muncul di papan')
ok(!w().diinvoice.some((c) => c.id === soCancel.id), 'SO cancel tidak muncul di Perlu Diinvoice')
ok(!w().diinvoice.some((c) => c.id === soLunas.id), 'SO yang sudah close tidak muncul di Perlu Diinvoice')
ok(!w().ditagih.concat(w().nunggak).some((c) => c.id === invLunas.id), 'invoice lunas tidak muncul di papan')

// Keterangan "sudah ditagih" terisi, tapi tidak menyaring
ok(w().ditagih.find((c) => c.id === invCash.id).sudahDitagihSejak !== null, 'kartu invCash membawa keterangan sudah ditagih')
ok(w().ditagih.find((c) => c.id === invTanpaJt.id).sudahDitagihSejak === null, 'invoice tanpa surat tagihan: keterangan null')


/* ---------------- Status faktur pajak ---------------- */
// Daftar status sah berbeda per perusahaan: SMA ['sudah','belum'], ST ['tanpa'].
const statusSah = features.fakturStatuses[0]
const barisInv = () => db.salesInvoices.find((r) => r.id === inv.row.id)
const sebelumTotal = barisInv().total
ok(S.setFakturStatus(inv.row.id, statusSah).ok, `faktur ditandai "${statusSah}"`)
ok(barisInv().fakturStatus === statusSah, 'status faktur tersimpan')
ok(barisInv().total === sebelumTotal, 'total invoice tidak berubah saat menandai faktur')
ok(!S.setFakturStatus(inv.row.id, 'ngawur').ok, 'status faktur di luar daftar ditolak')
ok(barisInv().fakturStatus === statusSah, 'status faktur tidak berubah setelah penolakan')

/* ---------------- Temuan tinjauan akhir ---------------- */

// Invoice bernilai nol: belum pernah dibayar, jadi computePaymentStatus bilang 'belum',
// padahal tidak ada yang perlu ditagih. Kartunya tidak boleh nyangkut di papan selamanya:
// Terima Bayar menolak nominal 0 (harus > 0) maupun 1 (melebihi sisa), jadi tidak ada
// jalan keluar dari dalam aplikasi.
const soNol = buatSo('2026-01-11', 'Bonus contoh barang', 2, 0)
const invNol = tagih(soNol, '2026-01-11', 'cash', '', kirim(soNol, '2026-01-11', 2))
ok(invNol.total === 0, 'fixture: invoice bernilai nol terbuat')
ok(S.salesInvoiceSummary(invNol).status === 'belum', 'fixture: statusnya "belum" walau tidak ada yang terutang')
ok(S.salesInvoiceSummary(invNol).outstanding === 0, 'fixture: sisa tagihannya nol')
ok(!w().ditagih.some((c) => c.id === invNol.id), 'invoice bernilai nol TIDAK muncul di Perlu Ditagih')
ok(!w().nunggak.some((c) => c.id === invNol.id), 'invoice bernilai nol TIDAK muncul di Nunggak')
ok(!S.recordReceivablePayment({ salesInvoiceId: invNol.id, paidAt: '2026-01-11', amount: 1, method: 'cash' }).ok,
   'memang tidak ada jalan keluar lewat Terima Bayar: nominal 1 ditolak')

// Urutan Nunggak harus benar-benar bisa gagal: butuh minimal dua invoice telat.
const soTelatLama = buatSo('2026-01-12', 'Barang telat lama', 1, 500000)
const invTelatLama = tagih(soTelatLama, '2026-01-12', 'tempo', '2026-01-15', kirim(soTelatLama, '2026-01-12', 1))
ok(w().nunggak.length >= 2, `fixture: ada ${w().nunggak.length} invoice nunggak (assert urutan jadi bermakna)`)
ok(w().nunggak[0].id === invTelatLama.id, 'Nunggak: yang paling lama telat benar-benar di urutan pertama')
const telatUrut = w().nunggak.map((c) => c.hariTelat)
ok(telatUrut.every((v, i) => i === 0 || telatUrut[i - 1] >= v), `Nunggak urut menurun: ${telatUrut.join(' > ')}`)

/* ---------------- Surat tagihan kembar ---------------- */
// Isi sama + tanggal sama = tidak perlu dibuat dua kali. Tanggal beda = penagihan
// baru, itu boleh.
const invTagih = S.salesInvoiceRows().find((r) => r.outstanding > 0)
const s1 = S.createBillingLetter({ customerId: invTagih.customerId, issuedAt: '2026-03-01', invoiceIds: [invTagih.id] })
ok(s1.ok, 'surat tagihan pertama dibuat: ' + s1.row.letterNo)
const s2 = S.createBillingLetter({ customerId: invTagih.customerId, issuedAt: '2026-03-01', invoiceIds: [invTagih.id] })
ok(!s2.ok, 'isi & tanggal sama ditolak: ' + s2.message)
const s3 = S.createBillingLetter({ customerId: invTagih.customerId, issuedAt: '2026-03-08', invoiceIds: [invTagih.id] })
ok(s3.ok, 'tanggal beda boleh dibuat lagi: ' + s3.row.letterNo)
const invLain = S.salesInvoiceRows().find((r) => r.outstanding > 0 && r.customerId === invTagih.customerId && r.id !== invTagih.id)
if (invLain) {
  const s4 = S.createBillingLetter({ customerId: invTagih.customerId, issuedAt: '2026-03-01', invoiceIds: [invTagih.id, invLain.id] })
  ok(s4.ok, 'tanggal sama tapi daftar invoice beda boleh: ' + s4.row.letterNo)
} else {
  ok(true, '(tidak ada invoice kedua pada customer itu untuk diuji)')
}
