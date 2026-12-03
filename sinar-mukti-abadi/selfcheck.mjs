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
ok(S.soPaymentStatus(so) === 'pending', 'SO baru: status pembayaran pending')

// Kirim bertahap
const sjA = S.createDeliveryNote({ salesOrderId: so.id, deliveredAt: '2026-01-02', lines: [{ salesOrderLineId: so.lines[0].id, qty: 2 }] })
ok(sjA.ok && /A\/SJ\//.test(sjA.row.sjNo), 'surat jalan pertama bersuffix A: ' + sjA.row.sjNo)
const sjB = S.createDeliveryNote({ salesOrderId: so.id, deliveredAt: '2026-01-03', lines: [{ salesOrderLineId: so.lines[0].id, qty: 2 }, { salesOrderLineId: so.lines[1].id, qty: 2 }] })
ok(sjB.ok && /B\/SJ\//.test(sjB.row.sjNo), 'surat jalan kedua bersuffix B: ' + sjB.row.sjNo)
ok(S.createDeliveryNote({ salesOrderId: so.id, deliveredAt: '2026-01-04', lines: [{ salesOrderLineId: so.lines[0].id, qty: 1 }] }).ok === false, 'kirim melebihi sisa ditolak')

// Terkirim penuh tapi belum diinvoice -> tetap open
ok(so.status === 'open', 'surat jalan lengkap tapi belum ada invoice = masih open')
ok(S.soPaymentStatus(so) === 'pending', 'tahap surat jalan: status pembayaran pending')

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
const kpd = S.saveSalesInvoice({ ...inv.row, kepada: 'PT Manual', penerima: 'Bu Sari', alamat: 'Jl. Manual 1' }, inv.row.id)
ok(kpd.ok && kpd.row.kepada === 'PT Manual' && kpd.row.penerima === 'Bu Sari' && kpd.row.alamat === 'Jl. Manual 1', 'Kepada manual invoice tersimpan')
// Aturan 2026-11-11 (revisi): Close/Open ditentukan tombol Sudah/Belum Faktur di SO.
ok(so.status === 'open', 'sudah diinvoice tapi belum ditandai faktur = masih open')
ok(S.soPaymentStatus(so) === 'belum_bayar', 'status pembayaran: belum_bayar')
ok(S.setSoFaktur(so.id, 'sudah').ok, 'SO terkirim penuh bisa ditandai sudah faktur')
ok(so.status === 'close' && so.fakturStatus === 'sudah', 'sudah faktur = close')
ok(db.salesInvoices.filter((i) => i.salesOrderId === so.id).every((i) => i.fakturStatus === 'sudah'),
   'semua invoice SO ikut berstatus sudah faktur')
ok(S.setSoFaktur(so.id, 'belum').ok && so.status === 'open', 'belum faktur = kembali open')
ok(db.salesInvoices.filter((i) => i.salesOrderId === so.id).every((i) => i.fakturStatus === 'belum'),
   'semua invoice SO ikut berstatus belum faktur')
ok(!S.setSoFaktur(so.id, 'ngawur').ok, 'status faktur di luar daftar ditolak')
S.setSoFaktur(so.id, 'sudah')

// Lunas -> tetap close, status pembayaran berubah
const sisa = S.salesInvoiceSummary(inv.row).outstanding
ok(S.recordReceivablePayment({ salesInvoiceId: inv.row.id, paidAt: '2026-01-06', amount: sisa, method: 'transfer' }).ok, 'pelunasan')
ok(so.status === 'close', 'lunas: status SO tetap close')
ok(S.soPaymentStatus(so) === 'sudah_dibayar', 'status pembayaran: sudah_dibayar')

// Hapus pembayaran -> tetap close, kembali belum_bayar
S.deleteReceivablePayment(db.receivablePayments.at(-1).id)
ok(so.status === 'close', 'pembayaran dihapus: status SO tetap close')
ok(S.soPaymentStatus(so) === 'belum_bayar', 'pembayaran dihapus: status pembayaran kembali belum_bayar')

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
ok(soSebagian.status === 'open' && S.soPaymentStatus(soSebagian) === 'pending', 'kirim sebagian belum diinvoice: open + pending')
const tolakFaktur = S.setSoFaktur(soSebagian.id, 'sudah')
ok(!tolakFaktur.ok && soSebagian.status === 'open', 'belum terkirim semua: tombol sudah faktur ditolak — ' + tolakFaktur.message)

// SO dibatalkan, masih ada sisa kirim
const soCancel = buatSo('2026-01-07', 'Mata Bor 9mm', 3, 70000)
S.cancelSalesOrder(soCancel.id)
ok(S.soPaymentStatus(soCancel) === null, 'SO cancel: tidak punya status pembayaran')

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
S.setSoFaktur(soLunas.id, 'sudah')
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

// DP saja yang dibayar -> status pembayaran "sebagian"
S.recordReceivablePayment({ salesInvoiceId: jadwal.rows[0].id, paidAt: '2026-04-03', amount: jadwal.rows[0].total, method: 'transfer' })
ok(S.soPaymentStatus(soDp) === 'sebagian', 'DP lunas, cicilan belum: status pembayaran sebagian')

// Lunasi seluruh jadwal; barang BELUM dikirim, jadi SO belum boleh Close.
jadwal.rows.forEach((r) => {
  const sisaR = S.salesInvoiceSummary(r).outstanding
  if (sisaR > 0) S.recordReceivablePayment({ salesInvoiceId: r.id, paidAt: '2026-04-05', amount: sisaR, method: 'transfer' })
})
ok(soDp.status === 'open', 'jadwal lunas tapi barang belum dikirim -> SO masih open')
ok(S.soPaymentStatus(soDp) === 'sudah_dibayar', 'jadwal lunas: status pembayaran sudah_dibayar walau SO masih open')
ok(W.worklist().dikirim.some((c) => c.id === soDp.id), 'SO berjadwal yang belum dikirim tetap muncul di Perlu Dikirim')
ok(!W.worklist().ditagih.concat(W.worklist().nunggak).some((c) => c.salesOrderId === soDp.id), 'jadwal lunas: tidak ada lagi tagihan tersisa')

// Kirim barangnya -> baru Close
kirim(soDp, '2026-04-10', 1)
ok(soDp.status === 'open', 'jadwal terbit + barang terkirim tapi belum faktur -> masih open')
ok(S.setSoFaktur(soDp.id, 'sudah').ok && soDp.status === 'close', 'ditandai sudah faktur -> close')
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

/* Lock payment (2026-11-11): uang kurang tidak bisa diinput. */
const sah = S.nominalSahSo(soAwal.id)
ok(sah.length === 4 && sah[0] === ja.rows[0].total && sah[1] === ja.rows[0].total + ja.rows[1].total,
   `nominal sah lintas SO = kumulatif per invoice utuh: ${sah.join(' | ')}`)

// Di antara dua nominal sah: ditolak, pesannya menyebut nominal sah
const tanggung = ja.rows[0].total + Math.round(ja.rows[1].total / 2)
const rt = S.recordPaymentAcrossSo(soAwal.id, { paidAt: '2026-05-02', amount: tanggung, method: 'transfer' })
ok(!rt.ok, 'lintas SO: nominal yang tidak pas melunasi invoice utuh ditolak')
ok(rt.message.includes(sah[0].toLocaleString('id-ID')) && rt.message.includes(sah[1].toLocaleString('id-ID')),
   'pesan penolakan menyebut nominal sah terdekat: ' + rt.message)
ok(db.receivablePayments.every((p) => !ja.rows.some((r) => r.id === p.salesInvoiceId)), 'penolakan tidak mencatat apa pun')

// Per invoice: kurang dari sisa ditolak
const rk = S.recordReceivablePayment({ salesInvoiceId: ja.rows[0].id, paidAt: '2026-05-02', amount: ja.rows[0].total - 1, method: 'transfer' })
ok(!rk.ok, 'bayar kurang dari sisa tagihan invoice ditolak')
ok(rk.message.includes(ja.rows[0].total.toLocaleString('id-ID')), 'pesan menyebut sisa tagihan: ' + rk.message)

// DP + cicilan pertama utuh sekaligus: diterima
const r1 = S.recordPaymentAcrossSo(soAwal.id, { paidAt: '2026-05-02', amount: sah[1], method: 'transfer', note: 'bayar awal' })
ok(r1.ok, 'satu pembayaran pas untuk DP + cicilan 1 diterima')
ok(r1.alokasi.length === 2, `dialokasikan ke ${r1.alokasi?.length} invoice, urut jatuh tempo terdekat`)
ok(S.salesInvoiceSummary(ja.rows[0]).status === 'lunas', 'tagihan DP jadi lunas')
ok(S.salesInvoiceSummary(ja.rows[1]).status === 'lunas', 'cicilan pertama lunas utuh')
ok(S.salesInvoiceSummary(ja.rows[3]).status === 'belum', 'cicilan terakhir belum tersentuh')

// Invoice lama yang sudah dibayar sebagian (data sebelum aturan ini): sisanya bisa dibayar pas
db.receivablePayments.push({ id: 99001, salesInvoiceId: invTelatLama.id, paidAt: '2026-01-20', amount: 100000, method: 'transfer', note: 'data lama' })
const sisaLama = S.salesInvoiceSummary(invTelatLama).outstanding
ok(!S.recordReceivablePayment({ salesInvoiceId: invTelatLama.id, paidAt: '2026-05-02', amount: sisaLama - 1, method: 'cash' }).ok,
   'invoice lama sebagian: kurang dari sisa tetap ditolak')
ok(S.recordReceivablePayment({ salesInvoiceId: invTelatLama.id, paidAt: '2026-05-02', amount: sisaLama, method: 'cash' }).ok,
   'invoice lama sebagian: sisa dibayar pas diterima')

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

// Lock payment: data contoh hanya berisi pembayaran yang pas melunasi invoicenya.
ok(benih.receivablePayments.every((p) => p.amount === benih.salesInvoices.find((i) => i.id === p.salesInvoiceId)?.total),
   'setiap pembayaran di data contoh = total invoicenya')

/* ---------------- Buka kembali SO (2026-11-11) ---------------- */
// Harga kadang berubah setelah SO jadi: invoice (dan pembayarannya) dihapus otomatis,
// surat jalan tetap, SO bisa diubah lagi.
const soUndo = buatSo('2026-06-01', 'Barang undo', 4, 100000)
const sjUndo = kirim(soUndo, '2026-06-02', 4)
const invUndo = tagih(soUndo, '2026-06-03', 'cash', '', sjUndo)
S.recordReceivablePayment({ salesInvoiceId: invUndo.id, paidAt: '2026-06-04', amount: invUndo.total, method: 'transfer', bukti: 'data:image/jpeg;base64,xx' })
S.setSoFaktur(soUndo.id, 'sudah')
const suratUndo = S.createBillingLetter({ customerId: cust.id, issuedAt: '2026-06-05', invoiceIds: [invUndo.id] }).row
ok(soUndo.status === 'close', 'fixture: SO undo sudah close')

const rinci = S.rincianBukaKembali(soUndo.id)
ok(rinci.invoices.length === 1 && rinci.invoices[0].fakturStatus === 'sudah', 'rincian menyebut invoice dan faktur pajaknya')
ok(rinci.payments.length === 1 && rinci.payments[0].amount === invUndo.total && rinci.payments[0].bukti === true, 'rincian menyebut pembayaran dan buktinya')
ok(rinci.letters.includes(suratUndo.letterNo), 'rincian menyebut surat tagihan yang terdampak')

const qtyOutSebelum = db.items.map((i) => i.qtyOut)
const hasil = S.bukaKembaliSo(soUndo.id)
ok(hasil.ok && hasil.invoiceCount === 1 && hasil.paymentCount === 1, 'buka kembali: 1 invoice dan 1 pembayaran dihapus')
ok(!db.salesInvoices.some((i) => i.salesOrderId === soUndo.id), 'invoice SO hilang')
ok(!db.receivablePayments.some((p) => p.salesInvoiceId === invUndo.id), 'pembayarannya ikut hilang, tidak yatim')
ok(db.deliveryNotes.some((d) => d.id === sjUndo.id), 'surat jalan tetap ada')
ok(soUndo.lines[0].qtyDelivered === 4, 'qty terkirim tidak berubah')
ok(db.items.every((it, k) => it.qtyOut === qtyOutSebelum[k]), 'stok barang tidak berubah')
ok(soUndo.status === 'open' && S.soPaymentStatus(soUndo) === 'pending', 'SO kembali open + pending')
ok(soUndo.fakturStatus === 'belum', 'buka kembali: status faktur SO kembali belum')
const suratSetelah = db.billingLetters.find((l) => l.id === suratUndo.id)
ok(suratSetelah && suratSetelah.invoices[0].dibatalkan === true, 'surat tagihan tetap ada, barisnya ditandai dibatalkan')

// Harga diubah, invoice dibuat ulang dari surat jalan yang sama
const ubahHarga = S.saveSalesOrder({ ...soUndo, lines: soUndo.lines.map((l) => ({ ...l, unitPrice: 120000 })) }, soUndo.id)
ok(ubahHarga.ok, 'SO bisa diubah harganya setelah dibuka kembali')
ok(S.deliveryNoteValue(sjUndo) === 480000, `nilai surat jalan ikut harga baru (${S.deliveryNoteValue(sjUndo)})`)
const invBaru = tagih(soUndo, '2026-06-06', 'cash', '', sjUndo)
ok(invBaru && invBaru.dpp === 480000, 'invoice baru memakai harga baru')
ok(soUndo.status === 'open', 'setelah diinvoice ulang SO tetap open sampai ditandai faktur')
S.setSoFaktur(soUndo.id, 'sudah')
const invSusulan = db.salesInvoices.find((i) => i.id === invBaru.id)
ok(invSusulan.fakturStatus === 'sudah' && soUndo.status === 'close', 'ditandai faktur lagi: close, invoicenya ikut sudah')

ok(!S.bukaKembaliSo(soCancel.id).ok, 'SO cancel tidak bisa dibuka kembali')
ok(!S.bukaKembaliSo(soSebagian.id).ok, 'SO tanpa invoice tidak perlu dibuka kembali')

// SO berjadwal: jadwal bisa diterbitkan ulang
const soJ = soBayar('dp', { dpAmount: 1000000, cicilanCount: 2, tempoDays: 30 }, 5000000).row
S.terbitkanJadwalTagihan(soJ.id, { invoiceDate: '2026-06-01' })
ok(S.bukaKembaliSo(soJ.id).ok, 'SO berjadwal dibuka kembali')
ok(S.terbitkanJadwalTagihan(soJ.id, { invoiceDate: '2026-06-02' }).ok, 'jadwal bisa diterbitkan ulang')
// id invoice yang dihapus bisa dipakai ulang oleh nextId: surat lama tidak boleh menempel ke invoice baru
ok(!S.billingLettersOfInvoice(invBaru.id).some((l) => l.id === suratUndo.id),
   `surat tagihan lama yang dibatalkan tidak ikut invoice baru (id lama ${invUndo.id}, id baru ${invBaru.id})`)

/* ---------------- PPN ikut supplier (2026-11-11) ---------------- */
const P = await import('./src/services/purchasing.js')
const supPpn = P.saveSupplier({ name: 'Supplier PKP', address: '-', phone: '-', pic: '-', kenaPpn: true })
const supNon = P.saveSupplier({ name: 'Supplier Non PKP', address: '-', phone: '-', pic: '-', kenaPpn: false })
const supLama = P.saveSupplier({ name: 'Supplier lama tanpa penanda', address: '-', phone: '-', pic: '-' })
delete supLama.kenaPpn
const beli = (sup, no) => P.savePurchaseInvoice({ supplierId: sup.id, invoiceNo: no, invoiceDate: '2026-06-01', paymentType: 'cash', dueDate: '', dpp: 1000000, note: '' })
ok(beli(supPpn, 'PB-1').ppn === 110000, 'supplier kena PPN: invoice pembelian PPN 11%')
const nonPpn = beli(supNon, 'PB-2')
ok(nonPpn.ppn === 0 && nonPpn.total === 1000000 && nonPpn.ppnEnabled === false, 'supplier non-PPN: invoice pembelian tanpa PPN')
ok(beli(supLama, 'PB-3').ppn === 110000, 'supplier lama tanpa penanda dianggap kena PPN')
ok(P.supplierKenaPpn(supLama) === true && P.supplierKenaPpn(supNon) === false, 'supplierKenaPpn membaca penanda dengan bawaan benar')

/* ---------------- Nunggak per customer (2026-11-11) ---------------- */
// Customer nunggak 3 nota -> satu kartu "nunggak 3x" dan satu surat tagihan berisi ketiganya.
const kelompok = W.worklist().nunggakCustomer
const nunggakPerInvoice = W.worklist().nunggak
ok(kelompok.length > 0, `fixture: ada ${kelompok.length} customer nunggak`)
const kc = kelompok.find((k) => k.id === cust.id)
const punyaCust = nunggakPerInvoice.filter((c) => S.salesInvoiceRows().find((r) => r.id === c.id)?.customerId === cust.id)
ok(kc && kc.jumlahNunggak === punyaCust.length, `customer uji nunggak ${kc?.jumlahNunggak}x = jumlah nota telatnya (${punyaCust.length})`)
ok(kc.outstanding === punyaCust.reduce((a, c) => a + c.outstanding, 0), 'total nunggak = jumlah sisa nota telat')
ok(kc.invoiceIds.length === kc.jumlahNunggak, 'kartu membawa semua nota telat untuk satu surat tagihan')
ok(kelompok.reduce((a, k) => a + k.jumlahNunggak, 0) === nunggakPerInvoice.length, 'tidak ada nota telat yang hilang dari pengelompokan')
const telatKelompok = kelompok.map((k) => k.hariTelat)
ok(telatKelompok.every((v, i) => i === 0 || telatKelompok[i - 1] >= v), 'customer yang paling lama telat di atas')
const satuSurat = S.createBillingLetter({ customerId: cust.id, issuedAt: '2026-07-01', invoiceIds: kc.invoiceIds })
ok(satuSurat.ok && satuSurat.row.invoices.length === kc.jumlahNunggak, `satu surat tagihan memuat ${satuSurat.row?.invoices.length} nota telat`)

/* ---------------- Faktur di tingkat SO: data lama ---------------- */
// Data lama menyimpan faktur per invoice. SO tanpa penanda diturunkan sekali:
// sudah faktur bila punya invoice dan semuanya 'sudah'.
const soLamaF = buatSo('2026-08-01', 'Data lama faktur', 1, 100000)
const invLamaF = tagih(soLamaF, '2026-08-02', 'cash', '', kirim(soLamaF, '2026-08-02', 1))
invLamaF.fakturStatus = 'sudah'
delete soLamaF.fakturStatus
S.syncAllSoStatus()
ok(soLamaF.fakturStatus === 'sudah' && soLamaF.status === 'close', 'data lama: invoice sudah faktur -> SO sudah faktur + close')
const soLamaB = buatSo('2026-08-01', 'Data lama belum', 1, 100000)
tagih(soLamaB, '2026-08-02', 'cash', '', kirim(soLamaB, '2026-08-02', 1))
delete soLamaB.fakturStatus
S.syncAllSoStatus()
ok(soLamaB.fakturStatus === 'belum' && soLamaB.status === 'open', 'data lama: invoice belum faktur -> SO belum faktur + open')

// Data contoh: status faktur invoice sama dengan SO-nya, dan Close hanya bila sudah faktur.
ok(benih.salesInvoices.every((i) => i.fakturStatus === (benih.salesOrders.find((so) => so.id === i.salesOrderId).fakturStatus === 'sudah' ? 'sudah' : 'belum')),
   'data contoh: faktur invoice mengikuti SO')
ok(benih.salesOrders.every((so) => so.status === 'cancel' || (so.status === 'close') === (so.fakturStatus === 'sudah')),
   'data contoh: close tepat pada SO sudah faktur')

/* ---------------- Rekap ikut Excel + pembelian (2026-11-27) ---------------- */
const R = await import('./src/services/rekap.js')
const { sheetData } = await import('./src/shared/utils/excel.js')
if (!db.cashAccounts.length) db.cashAccounts.push({ id: 1, code: 'CASH-001', name: 'Cash Tunai', type: 'CASH' })

const tiga = [{ id: 1, paidAt: '2026-01-02', amount: 300 }, { id: 2, paidAt: '2026-01-03', amount: 300 }, { id: 3, paidAt: '2026-01-04', amount: 400 }]
const lab = R.labelPembayaran(tiga, 1000)
ok(lab.get(1) === 'DP-1' && lab.get(2) === 'DP-2' && lab.get(3) === 'Lunas', 'keterangan otomatis DP-1, DP-2, Lunas')
const bd = R.barisDatabase(1000, tiga)
ok(bd.dp1 === 300 && bd.dp2 === 300 && bd.dp3 === null && bd.pelunasan === 400 && bd.sisa === 0 && bd.nominalValid === 1000, 'baris DATABASE: DP-1, DP-2, pelunasan, sisa 0')
const lima = [1, 2, 3, 4, 5].map((i) => ({ id: i, paidAt: `2026-01-0${i}`, amount: 100 }))
const bd5 = R.barisDatabase(1000, lima)
ok(bd5.dp3 === 300 && bd5.pelunasan === null && bd5.sisa === 500 && /gabungan 3/.test(bd5.ketTambahan), 'pembayaran ke-3 dst. dijumlah ke DP-3')
ok(R.labelPembayaran([tiga[2], tiga[0]], 700).get(3) === 'Lunas', 'label dihitung ulang dari urutan setelah ada yang dihapus')
ok(R.cashAccountLabel({ method: 'transfer' }) === 'Transfer (lama)', 'pembayaran lama tanpa akun kas tetap terbaca')

const sup = P.saveSupplier({ name: 'Surya Mandiri', kenaPpn: false, bankAccount: 'BCA 588' })
const piT = P.savePurchaseInvoice({ supplierId: sup.id, invoiceNo: 'D04826', invoiceDate: '2026-01-05', tempoDays: 30, dpp: 5294000 })
ok(piT.dueDate === '2026-02-04' && piT.paymentType === 'tempo', 'tempo 30 hari dari 05/01 = jatuh tempo 04/02 (sama dengan Excel)')
ok(piT.total === 5294000, 'supplier non-PPN: nilai invoice = DPP')
const piC = P.savePurchaseInvoice({ supplierId: sup.id, invoiceNo: 'SRP030126', invoiceDate: '2026-01-03', tempoDays: 0, dpp: 144000 })
ok(piC.paymentType === 'cash' && piC.dueDate === '', 'tempo 0 = cash, tanpa jatuh tempo')
ok(!P.recordPurchasePayment({ purchaseInvoiceId: piC.id, paidAt: '2026-01-03', amount: 144000 }).ok, 'bayar hutang tanpa pilih kas/bank ditolak')
ok(P.recordPurchasePayment({ purchaseInvoiceId: piC.id, paidAt: '2026-01-03', amount: 144000, cashAccountId: db.cashAccounts[0].id }).ok, 'bayar hutang dari kas')
const hs = P.hutangPerSupplier().find((s) => s.id === sup.id)
ok(hs.invoiceCount === 2 && hs.outstanding === 5294000, 'hutang per supplier: 2 invoice, sisa 5.294.000')

const shP = R.sheetsPembelian(P.purchaseInvoiceRows().filter((r) => r.supplierId === sup.id))
ok(shP.map((s) => s.name).join() === 'DATABASE,INVOICE,PEMBAYARAN,SUPPLIER,KAS BANK', 'rekap pembelian: 5 sheet seperti Excel')
const dataDb = sheetData(shP[0])
ok(dataDb[0].length === 18 && dataDb[0][7].value === 'NOMINAL VALID', 'sheet DATABASE pembelian: 18 kolom')
ok(dataDb[1][3].type === Date && dataDb[1][6].type === Number, 'tanggal = Date, nominal = Number')
ok(shP[4].rows.find((a) => a.code === 'CASH-001').total === 144000, 'KAS BANK menjumlah pembayaran per akun')
const shJ = R.sheetsPenjualan(S.salesInvoiceRows())
ok(shJ.map((s) => s.name).join() === 'DATABASE,INVOICE,PEMBAYARAN,CUSTOMER,KAS BANK' && sheetData(shJ[0])[0].length === 20, 'rekap penjualan: 5 sheet, DATABASE 20 kolom')
// Langkah berikutnya nota pembelian
const tahap = (inv) => P.purchaseInvoiceRows().find((r) => r.id === inv.id)
ok(tahap(piT).next === 'barang', 'nota tanpa barang: langkah berikutnya isi barang')
P.saveItem({ purchaseInvoiceId: piT.id, name: 'Plat', unit: 'pcs', qty: 10, unitPrice: 529400 })
ok(tahap(piT).next === 'bayar', 'barang pas dengan nilai nota: langkah berikutnya bayar')
P.saveItem({ purchaseInvoiceId: piC.id, name: 'Baut', unit: 'pcs', qty: 1, unitPrice: 144000 })
ok(tahap(piC).next === 'selesai', 'barang pas + lunas: selesai')
// Nilai nota = jumlah barang (2026-11-30)
const piB = P.savePurchaseInvoice({ supplierId: supPpn.id, invoiceNo: 'NB-1', invoiceDate: '2026-01-05', tempoDays: 0 })
ok(piB.total === 0, 'nota baru tanpa barang bernilai 0')
P.saveItem({ purchaseInvoiceId: piB.id, name: 'A', unit: 'pcs', qty: 2, unitPrice: 100000 })
const itB = P.saveItem({ purchaseInvoiceId: piB.id, name: 'B', unit: 'pcs', qty: 1, unitPrice: 50000 })
ok(piB.dpp === 250000 && piB.ppn === 27500 && piB.total === 277500, `nilai nota = jumlah barang + PPN (${piB.total})`)
P.recordPurchasePayment({ purchaseInvoiceId: piB.id, paidAt: '2026-01-05', amount: 250000, cashAccountId: db.cashAccounts[0].id })
const hapusB = P.deleteItem(itB.id)
ok(!hapusB.ok && /dibayar melebihi/.test(hapusB.message) && piB.total === 277500, 'hapus barang ditolak bila bayar melebihi sisa nilai')
// Nota lama bernilai manual & sudah dibayar: isi barang yang lebih kecil ditolak, yang cukup diterima.
const piL = P.savePurchaseInvoice({ supplierId: supPpn.id, invoiceNo: 'NL-1', invoiceDate: '2026-01-06', tempoDays: 0, dpp: 1000000 })
P.recordPurchasePayment({ purchaseInvoiceId: piL.id, paidAt: '2026-01-06', amount: 1110000, cashAccountId: db.cashAccounts[0].id })
const kecil = P.saveItems(piL.id, [{ name: 'X', unit: 'pcs', qty: 1, unitPrice: 100000 }])
ok(!kecil.ok && piL.total === 1110000, 'isi barang ditolak bila nilai nota jadi di bawah yang sudah dibayar')
const pas = P.saveItems(piL.id, [{ name: 'X', unit: 'pcs', qty: 1, unitPrice: 400000 }, { name: 'Y', unit: 'pcs', qty: 2, unitPrice: 300000 }])
ok(pas.ok && piL.total === 1110000, 'isi semua barang sekaligus diterima')
// Ubah harga/qty barang tersimpan
const [itX, itY] = P.itemsOf(piL.id)
ok(P.updateItem(itX.id, { qty: 1, unitPrice: 500000 }).ok && itX.subtotal === 500000 && piL.total === 1221000, `naikkan harga: nilai nota ikut (${piL.total})`)
ok(!P.updateItem(itX.id, { qty: 1, unitPrice: 100 }).ok && piL.total === 1221000, 'harga terlalu kecil (nota < dibayar) ditolak')
itY.qtyOut = 2
ok(!P.updateItem(itY.id, { qty: 1, unitPrice: 300000 }).ok && itY.qty === 2, 'qty di bawah yang sudah keluar ditolak')
itY.qtyOut = 0
// Ganti nama barang: hanya lot ini yang berubah, nama kosong ditolak
ok(P.updateItem(itX.id, { qty: 1, unitPrice: 500000, name: ' X baru ' }).ok && itX.name === 'X baru' && itY.name === 'Y', 'ganti nama barang nota (lot ini saja)')
ok(!P.updateItem(itX.id, { qty: 1, unitPrice: 500000, name: '  ' }).ok && itX.name === 'X baru', 'nama barang kosong ditolak')
ok(P.updateItem(itX.id, { qty: 1, unitPrice: 500000 }).ok && itX.name === 'X baru', 'tanpa name: nama lama dipertahankan')
P.updateItem(itX.id, { qty: 1, unitPrice: 500000, name: 'X' })
// Langkah berikutnya SO (tombol utama di daftar SO)
const soL = buatSo('2026-09-01', 'Langkah', 2, 50000)
ok(S.soLangkah(soL) === 'kirim', 'SO baru: langkah kirim')
const sjL = kirim(soL, '2026-09-02', 2)
ok(S.soLangkah(soL) === 'nota', 'terkirim penuh: langkah buat nota')
const invL = tagih(soL, '2026-09-03', 'cash', '', sjL)
ok(S.soLangkah(soL) === 'faktur', 'sudah nota, belum faktur: langkah faktur')
S.setSoFaktur(soL.id, 'sudah')
ok(S.soLangkah(soL) === 'bayar', 'sudah faktur, belum dibayar: langkah terima bayar')
S.recordReceivablePayment({ salesInvoiceId: invL.id, paidAt: '2026-09-04', amount: S.salesInvoiceSummary(invL).outstanding, method: 'cash' })
ok(S.soLangkah(soL) === 'selesai', 'lunas + faktur: selesai')
ok(S.soLangkah(soCancel) === 'batal', 'SO batal: tidak ada langkah')

// Hapus nota per baris: SJ kembali belum diinvoice, akhiran nomor tidak kembar, surat tagihan ditandai batal
const soHapus = buatSo('2026-02-01', 'Mata Bor Hapus', 2, 50000)
const sjH1 = kirim(soHapus, '2026-02-01', 1), sjH2 = kirim(soHapus, '2026-02-02', 1)
const invHA = tagih(soHapus, '2026-02-01', 'cash', '', sjH1), invHB = tagih(soHapus, '2026-02-02', 'cash', '', sjH2)
ok(invHB.invoiceNo.split('/')[0].endsWith('B'), 'nota kedua berakhiran B: ' + invHB.invoiceNo)
ok(S.deleteSalesInvoice(invHA.id).ok && S.uninvoicedDeliveryNotes(soHapus.id).length === 1, 'hapus nota pertama: 1 SJ kembali belum diinvoice')
const invHC = tagih(soHapus, '2026-02-03', 'cash', '', sjH1)
ok(invHC.invoiceNo.split('/')[0] !== invHB.invoiceNo.split('/')[0], 'nota baru tidak memakai ulang akhiran B: ' + invHC.invoiceNo)
const suratH = S.createBillingLetter({ customerId: cust.id, issuedAt: '2026-02-04', invoiceIds: [invHB.id] }).row
ok(S.deleteSalesInvoice(invHB.id).ok && suratH.invoices[0].dibatalkan === true, 'hapus nota bersurat tagihan: baris surat ditandai batal')
ok(/pembayaran/.test(S.deleteSalesInvoice(invLunas.id).message || ''), 'nota yang sudah dibayar tidak bisa dihapus')

const { terbilang } = await import('./src/shared/utils/format.js')
ok(terbilang(1398600) === 'Satu Juta Tiga Ratus Sembilan Puluh Delapan Ribu Enam Ratus Rupiah', 'terbilang sesuai sample nota')
ok(terbilang(111011) === 'Seratus Sebelas Ribu Sebelas Rupiah', 'terbilang seratus/sebelas: ' + terbilang(111011))
const { tinggiKertas } = await import('./src/shared/utils/cetak.js')
ok(tinggiKertas(500) === 14 && tinggiKertas(600) === 28, 'nota pendek 14 cm, panjang 28 cm')

// Nama mirip & alokasi stok antar nota.
{
  const P = await import('./src/services/purchasing.js')
  ok(P.namaMirip('Nachi Mata Bor dia 6.2 mm', 'Nachi Mata  Bor dia. 6.2mm') === true, 'nama mirip: beda spasi/titik')
  ok(P.namaMirip('Nachi Mata Bor dia 6.2 mm', 'Nachi Mata Bor dia 6.5 mm') === false, 'nama beda ukuran tidak dianggap mirip')
  ok(P.namaMirip('Mata Bor 18.0 mm', 'Mata Bor 18 mm') === true, '18.0 = 18')
  const a = { id: 9001, name: 'Uji Lot', qty: 1, qtyOut: 0, unitPrice: 1000 }
  const b = { id: 9002, name: 'uji  lot', qty: 2, qtyOut: 0, unitPrice: 1200 }
  db.items.push(a, b)
  ok(P.stokSenama(a) === 3, 'stok senama terakumulasi')
  const al = P.alokasiStok(a, 2)
  ok(al.length === 2 && al[0].qty === 1 && al[1].qty === 1, 'alokasi FIFO antar lot')
  db.items.splice(db.items.indexOf(a), 2)
}

// ST (tanpa PPN): tidak ada langkah faktur; Close = terkirim + semua SJ dinota, fakturStatus 'belum' diabaikan.
{
  const ppnAsli = features.ppn
  features.ppn = false
  const st = S.saveSalesOrder({ customerId: cust.id, orderDate: '2026-09-01', poNo: '', note: '', lines: [{ description: 'Jasa ST', unit: 'unit', qty: 1, unitPrice: 50000 }] }).row
  const sj = S.createDeliveryNote({ salesOrderId: st.id, deliveredAt: '2026-09-01', lines: [{ salesOrderLineId: st.lines[0].id, qty: 1 }] })
  ok(st.status === 'open' && S.soLangkah(st) === 'nota', 'ST: terkirim belum dinota = open, langkah nota')
  S.saveSalesInvoice({ customerId: cust.id, salesOrderId: st.id, invoiceDate: '2026-09-02', paymentType: 'tempo', dueDate: '2026-10-02', deliveryNoteIds: [sj.row.id] })
  st.fakturStatus = 'belum'
  S.syncAllSoStatus()
  ok(st.status === 'close' && S.soLangkah(st) === 'bayar', 'ST: terkirim + dinota = close walau fakturStatus belum, langkah bayar')
  ok(!S.setSoFaktur(st.id, 'sudah').ok, 'ST: tandai faktur ditolak')
  features.ppn = ppnAsli
}
