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

/* ---------------- Kesepakatan bayar di SO: DP / Tempo / Full Payment ---------------- */
// Aturannya: cicilan lebih dari satu, atau ada DP -> invoice lahir dari JADWAL.
// Selain itu (Full Payment, atau Tempo sekali bayar) -> invoice tetap lahir dari
// surat jalan seperti sebelumnya.
const soBayar = (term, extra, harga = 10000000) =>
  S.saveSalesOrder({
    customerId: cust.id, orderDate: '2026-04-01', poNo: '', note: '',
    paymentTerm: term, ...extra,
    lines: [{ description: 'Mesin produksi', unit: 'unit', qty: 1, unitPrice: harga }],
  })

ok(!soBayar('dp', { dpAmount: 0, cicilanCount: 3, tempoDays: 30 }).ok, 'DP tanpa nominal ditolak')
ok(!soBayar('dp', { dpAmount: 12000000, cicilanCount: 3, tempoDays: 30 }).ok, 'DP melebihi nilai SO ditolak')
ok(!soBayar('dp', { dpAmount: 3000000, cicilanCount: 0, tempoDays: 30 }).ok, 'DP tanpa jumlah cicilan ditolak')
ok(!soBayar('tempo', { tempoDays: 0, cicilanCount: 1 }).ok, 'Tempo tanpa jumlah hari ditolak')
ok(!soBayar('tempo', { tempoDays: 30, cicilanCount: 0 }).ok, 'Tempo tanpa jumlah cicilan ditolak')
ok(soBayar('full', {}).ok, 'Full Payment tidak perlu isian tambahan')

// Full Payment: invoice dari surat jalan, tanpa jatuh tempo
const soFull = soBayar('full', {}).row
const invFull = S.saveSalesInvoice({
  customerId: cust.id, salesOrderId: soFull.id, invoiceDate: '2026-04-02',
  deliveryNoteIds: [kirim(soFull, '2026-04-02', 1).id],
}).row
ok(invFull.paymentType === 'cash' && !invFull.dueDate, 'Full Payment: invoice tanpa jatuh tempo, terms ikut SO')

// Tempo sekali bayar: tetap dari surat jalan, jatuh tempo diturunkan dari SO
const soTempo = soBayar('tempo', { tempoDays: 45, cicilanCount: 1 }).row
const invTempo = S.saveSalesInvoice({
  customerId: cust.id, salesOrderId: soTempo.id, invoiceDate: '2026-04-02',
  deliveryNoteIds: [kirim(soTempo, '2026-04-02', 1).id],
}).row
ok(invTempo.paymentType === 'tempo', 'Tempo: invoice bertipe tempo')
ok(invTempo.dueDate === '2026-05-17', `Tempo 45 hari dari 2026-04-02 -> ${invTempo.dueDate}`)
ok(!S.terbitkanJadwalTagihan(soTempo.id, { invoiceDate: '2026-04-03' }).ok, 'Tempo sekali bayar tidak punya jadwal')

// Tempo BERCICILAN: dari jadwal, tanpa DP
const soTempoCicil = soBayar('tempo', { tempoDays: 30, cicilanCount: 4 }, 8000000).row
const jt = S.terbitkanJadwalTagihan(soTempoCicil.id, { invoiceDate: '2026-04-02' })
ok(jt.ok && jt.rows.length === 4, `Tempo 4x cicilan -> ${jt.rows.length} invoice, tanpa tagihan DP`)
ok(jt.rows.every((r) => r.scheduleKind === 'cicilan'), 'semua invoice tempo bercicilan bertanda cicilan')
ok(jt.rows.reduce((a, r) => a + r.dpp, 0) === 8000000, `jumlah cicilan (pra-PPN) = nilai SO (${jt.rows.reduce((a, r) => a + r.dpp, 0)})`)
ok(jt.rows[0].dueDate === '2026-05-02' && jt.rows[3].dueDate === '2026-07-31',
   `cicilan tempo berjarak 30 hari: ${jt.rows.map((r) => r.dueDate).join(' | ')}`)

// DP: satu tagihan DP + N cicilan, dari jadwal, tanpa perlu surat jalan
const soDp = soBayar('dp', { dpAmount: 3000000, cicilanCount: 3, tempoDays: 30 }).row
const jadwal = S.terbitkanJadwalTagihan(soDp.id, { invoiceDate: '2026-04-02' })
ok(jadwal.ok, 'jadwal DP terbit tanpa surat jalan')
ok(jadwal.rows.length === 4, `1 tagihan DP + 3 cicilan = ${jadwal.rows.length} invoice`)
ok(jadwal.rows[0].dpp === 3000000, `tagihan DP pra-PPN = nominal DP (${jadwal.rows[0].dpp})`)
ok(jadwal.rows[0].total === 3000000 + (features.ppn ? 330000 : 0), `tagihan DP + PPN = ${jadwal.rows[0].total}`)
const sisaCicilan = jadwal.rows.slice(1).reduce((a, r) => a + r.dpp, 0)
ok(sisaCicilan === 10000000 - 3000000, `jumlah cicilan = sisa setelah DP (${sisaCicilan})`)
ok(jadwal.rows[1].dueDate === '2026-05-02' && jadwal.rows[3].dueDate === '2026-07-01',
   `cicilan berjarak 30 hari: ${jadwal.rows.map((r) => r.dueDate).join(' | ')}`)
const noJadwal = jadwal.rows.map((r) => r.invoiceNo.split('/')[0])
ok(new Set(noJadwal).size === 4, `nomor invoice tidak kembar: ${noJadwal.join(', ')}`)
ok(jadwal.rows[0].scheduleKind === 'dp' && jadwal.rows[1].scheduleKind === 'cicilan', 'tiap invoice ditandai DP atau cicilan')
ok(/DP/.test(jadwal.rows[0].scheduleLabel) && /1\s*\/\s*3/.test(jadwal.rows[1].scheduleLabel),
   `keterangan terbaca: "${jadwal.rows[0].scheduleLabel}" / "${jadwal.rows[1].scheduleLabel}"`)
ok(!S.terbitkanJadwalTagihan(soDp.id, { invoiceDate: '2026-04-03' }).ok, 'jadwal tidak bisa diterbitkan dua kali')

// Pembulatan: tidak boleh ada rupiah yang hilang atau berlebih
const soGanjil = soBayar('dp', { dpAmount: 1000000, cicilanCount: 3, tempoDays: 30 }, 10000000).row
const jg = S.terbitkanJadwalTagihan(soGanjil.id, { invoiceDate: '2026-04-02' })
ok(jg.rows.reduce((a, r) => a + r.dpp, 0) === 10000000,
   `pembagian tidak ganjil: jadwal pra-PPN = nilai SO (${jg.rows.reduce((a, r) => a + r.dpp, 0)})`)

// Lunasi seluruh jadwal; barang BELUM dikirim, jadi SO belum boleh Close.
jadwal.rows.forEach((r) => S.recordReceivablePayment({ salesInvoiceId: r.id, paidAt: '2026-04-05', amount: S.salesInvoiceSummary(r).outstanding, method: 'transfer' }))
ok(soDp.status === 'open', 'jadwal lunas tapi barang belum dikirim -> SO masih open')
ok(W.worklist().dikirim.some((c) => c.id === soDp.id), 'SO berjadwal yang belum dikirim tetap muncul di Perlu Dikirim')
ok(!W.worklist().ditagih.concat(W.worklist().nunggak).some((c) => c.salesOrderId === soDp.id), 'jadwal lunas: tidak ada lagi tagihan tersisa')

// Kirim barangnya -> baru Close
kirim(soDp, '2026-04-10', 1)
ok(soDp.status === 'close', 'jadwal lunas + barang terkirim -> SO close')
ok(!W.worklist().diinvoice.some((c) => c.id === soDp.id),
   'surat jalan SO berjadwal TIDAK nyangkut di Perlu Diinvoice (ditagih dari jadwal, bukan dari surat jalan)')

/* ---------------- Bayar lebih awal / sekaligus ---------------- */
// Customer bisa bayar sebelum jatuh tempo, dan bisa melunasi beberapa cicilan
// sekaligus dengan satu transferan. Tanpa ini admin harus mencatat per invoice
// dan nominal penuh akan ditolak karena "melebihi sisa" tiap invoice.
const soAwal = soBayar('dp', { dpAmount: 2000000, cicilanCount: 3, tempoDays: 30 }, 8000000).row
const ja = S.terbitkanJadwalTagihan(soAwal.id, { invoiceDate: '2026-05-01' })
ok(ja.ok && ja.rows.length === 4, 'fixture: jadwal 1 DP + 3 cicilan')

const totalJadwal = ja.rows.reduce((a, r) => a + r.total, 0)
// Satu invoice saja tidak bisa menampung nominal sebesar itu
ok(!S.recordReceivablePayment({ salesInvoiceId: ja.rows[0].id, paidAt: '2026-05-02', amount: totalJadwal, method: 'transfer' }).ok,
   'satu invoice menolak nominal sebesar seluruh jadwal (memang begitu)')

// Bayar sebagian lintas invoice: DP penuh + separuh cicilan pertama
const sebagian = ja.rows[0].total + Math.round(ja.rows[1].total / 2)
const r1 = S.recordPaymentAcrossSo(soAwal.id, { paidAt: '2026-05-02', amount: sebagian, method: 'transfer', note: 'bayar awal' })
ok(r1.ok, 'satu pembayaran dialokasikan lintas invoice')
ok(r1.alokasi.length === 2, `dialokasikan ke ${r1.alokasi?.length} invoice, urut jatuh tempo terdekat`)
ok(S.salesInvoiceSummary(ja.rows[0]).status === 'lunas', 'tagihan DP jadi lunas')
ok(S.salesInvoiceSummary(ja.rows[1]).status === 'dp', 'cicilan pertama jadi sebagian')
ok(S.salesInvoiceSummary(ja.rows[3]).status === 'belum', 'cicilan terakhir belum tersentuh')

// Lunasi seluruh sisanya sekaligus, jauh sebelum jatuh tempo
const sisaSo = S.soBilling(soAwal).sisa
const r2 = S.recordPaymentAcrossSo(soAwal.id, { paidAt: '2026-05-03', amount: sisaSo, method: 'transfer' })
ok(r2.ok, `pelunasan lebih awal sebesar sisa SO (${sisaSo}) diterima`)
ok(S.soBilling(soAwal).sisa === 0, 'tidak ada sisa tagihan lagi')
ok(ja.rows.every((r) => S.salesInvoiceSummary(r).status === 'lunas'), 'keempat invoice lunas')
ok(!S.recordPaymentAcrossSo(soAwal.id, { paidAt: '2026-05-04', amount: 1, method: 'transfer' }).ok,
   'tidak bisa bayar lagi kalau sudah tidak ada sisa')
ok(!S.recordPaymentAcrossSo(soAwal.id, { paidAt: '2026-05-04', amount: 0, method: 'transfer' }).ok, 'nominal nol ditolak')

// Kelebihan bayar tidak boleh diterima diam-diam
const soLebih = soBayar('tempo', { tempoDays: 30, cicilanCount: 2 }, 4000000).row
const jl = S.terbitkanJadwalTagihan(soLebih.id, { invoiceDate: '2026-05-01' })
const lebih = jl.rows.reduce((a, r) => a + r.total, 0) + 1
ok(!S.recordPaymentAcrossSo(soLebih.id, { paidAt: '2026-05-02', amount: lebih, method: 'transfer' }).ok,
   'nominal melebihi total sisa SO ditolak, bukan diterima lalu hilang')

/* ---------------- Data contoh tetap sehat ---------------- */
const { buildSeed } = await import('./src/services/seed.js')
const benih = buildSeed()
const jadwalBenih = benih.salesInvoices.filter((i) => i.scheduleKind)
ok(jadwalBenih.length > 0, `data contoh memuat ${jadwalBenih.length} invoice berjadwal`)
ok(jadwalBenih.every((i) => i.dpp > 0 && i.total > 0), 'tidak ada invoice berjadwal bernilai nol atau negatif')
benih.salesOrders.filter((so) => so.paymentTerm === 'dp').forEach((so) => {
  const nilai = so.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0)
  ok(so.dpAmount > 0 && so.dpAmount < nilai, `SO ${so.soNo}: DP ${so.dpAmount} wajar terhadap nilai ${nilai}`)
  const punya = benih.salesInvoices.filter((i) => i.salesOrderId === so.id)
  ok(punya.reduce((a, i) => a + i.dpp, 0) === nilai, `SO ${so.soNo}: jumlah jadwal (pra-PPN) = nilai SO`)
})
