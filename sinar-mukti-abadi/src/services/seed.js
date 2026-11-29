import { company, features } from '@/config/company'
import { docNumber } from './numbering'

// Data contoh yang cukup banyak untuk mencoba seluruh alur. Tanggalnya relatif
// terhadap hari ini supaya papan kerja selalu masuk akal: ada yang baru, ada yang
// mendekati jatuh tempo, ada yang sudah telat berbulan-bulan.
const d = (offset) => {
  const x = new Date()
  x.setDate(x.getDate() + offset)
  return x.toISOString().slice(0, 10)
}

// Ikut sheet KODE PEN di sampel penjualan + pembelian customer.
export const CASH_ACCOUNTS = [
  { id: 1, code: 'CASH-001', name: 'Cash Tunai', type: 'CASH' },
  { id: 2, code: 'BRIA-001', name: 'Transfer Bank BRI', type: 'BRI-A' },
  { id: 3, code: 'BCAA-001', name: 'Transfer Bank BCA', type: 'BCA-A' },
  { id: 4, code: 'BPD-001', name: 'Transfer Bank BPD', type: 'BPD' },
  { id: 5, code: 'BCAN-001', name: 'Transfer Bank BCA-N', type: 'BCA-N' },
]

export function buildSeed() {
  const users = [
    { id: 1, name: 'Administrator', email: 'admin@' + company.code + '.id', username: 'admin', password: 'admin123', role: 'admin', isActive: true },
    { id: 2, name: 'Pemilik', email: 'owner@' + company.code + '.id', username: 'owner', password: 'owner123', role: 'owner', isActive: true },
  ]

  const C = [
    ['PT Unggul Jaya Abadi', 'Jl. Ki Ageng Pengging No. 40, Tegal, Gergunung, Klaten Utara, Klaten, Jawa Tengah 57434', 'Bp Rohmad', '0272-321001', '03.010.033.7-887.000'],
    ['Berkah Cipta Sadana', 'Desa Nungso Baru 02/05, Manang, Grogol, Sukoharjo, Jawa Tengah 57552', 'Bp Ari', '0271-621002', '-'],
    ['Anugrah Enzi', 'Jl. Kepatihan No. 4, Kepatihan Wetan, Jebres, Surakarta, Jawa Tengah 57191', 'Ibu Sisi', '0271-641003', '02.333.444.5-666.000'],
    ['Bengkel Anugrah Mandiri', 'Jl. Raya Solo-Jogja KM 12, Delanggu, Klaten', 'Bp Robi', '0272-551004', '-'],
    ['CV Karya Logam Perkasa', 'Jl. Kenjeran No. 101, Surabaya, Jawa Timur', 'Ibu Rina', '031-7788005', '01.555.666.7-888.000'],
    ['PT Sinar Mesin Nusantara', 'Kawasan Industri Candi Blok 7, Semarang, Jawa Tengah', 'Bp Hendra', '024-7611006', '04.777.888.9-111.000'],
    ['UD Teknik Makmur', 'Jl. Pemuda No. 23, Boyolali, Jawa Tengah', 'Bp Slamet', '0276-321007', '-'],
    ['PT Baja Sentosa', 'Jl. Margomulyo No. 8, Surabaya, Jawa Timur', 'Ibu Dewi', '031-7455008', '05.222.333.4-555.000'],
  ]
  const customers = C.map(([name, address, pic, phone, npwp], i) => ({
    id: i + 1, code: `${company.shortName}-${String(i + 1).padStart(3, '0')}`, name, address, pic, phone, npwp,
  }))

  const suppliers = features.purchasing
    ? [
        { id: 1, code: 'SUP-001', name: 'PT Baja Nusantara', address: 'Jl. Margomulyo 8, Surabaya', phone: '031-7788001', pic: 'Bp Hadi', kenaPpn: true, bankAccount: 'BCA 891-504-7978 a.n PT Baja Nusantara' },
        { id: 2, code: 'SUP-002', name: 'UD Teknik Jaya', address: 'Jl. Kedungdoro 22, Surabaya', phone: '031-7788002', pic: 'Ibu Sari', kenaPpn: false, bankAccount: 'BRI 0021-01-000123-30-5 a.n Sari Wulandari' },
        { id: 3, code: 'SUP-003', name: 'PT Nachi Indonesia', address: 'Kawasan MM2100 Blok C, Cikarang', phone: '021-8981003', pic: 'Bp Tanaka', kenaPpn: true },
      ]
    : []

  const purchaseInvoices = features.purchasing
    ? [
        { id: 1, invoiceNo: 'INV-BN-00123', supplierId: 1, invoiceDate: d(-55), paymentType: 'tempo', tempoDays: 30, dueDate: d(-25), ppnEnabled: features.ppn, dpp: 20000000, ppn: features.ppn ? 2200000 : 0, total: features.ppn ? 22200000 : 20000000, note: 'Plat besi & besi siku' },
        { id: 2, invoiceNo: 'INV-TJ-00088', supplierId: 2, invoiceDate: d(-40), paymentType: 'cash', tempoDays: 0, dueDate: '', ppnEnabled: false, dpp: 6500000, ppn: 0, total: 6500000, note: 'Sparepart mesin (supplier non-PPN)' },
        { id: 3, invoiceNo: 'INV-NCH-04412', supplierId: 3, invoiceDate: d(-20), paymentType: 'tempo', tempoDays: 30, dueDate: d(10), ppnEnabled: features.ppn, dpp: 14000000, ppn: features.ppn ? 1540000 : 0, total: features.ppn ? 15540000 : 14000000, note: 'Mata bor Nachi 1 set' },
      ]
    : []

  const purchasePayments = features.purchasing
    ? [
        { id: 1, purchaseInvoiceId: 1, paidAt: d(-50), amount: 7000000, method: 'transfer', cashAccountId: 5, note: 'DP 30%' },
        { id: 2, purchaseInvoiceId: 2, paidAt: d(-40), amount: 6500000, method: 'cash', cashAccountId: 1, note: 'Lunas di tempat' },
      ]
    : []

  // Mata bor dia 5-14 mm, harga modal naik bertahap. Plus beberapa barang lain.
  const BOR = Array.from({ length: 10 }, (_, i) => {
    const mm = 5 + i
    return { code: `BRG-${String(i + 1).padStart(3, '0')}`, purchaseInvoiceId: 3, name: `Nachi Mata Bor dia ${mm}.0 mm`, unit: 'pcs', qty: 40, unitPrice: 15000 + i * 5000 }
  })
  const LAIN = [
    { code: 'BRG-011', purchaseInvoiceId: 1, name: 'Plat Besi 2mm', unit: 'lembar', qty: 50, unitPrice: 240000 },
    { code: 'BRG-012', purchaseInvoiceId: 1, name: 'Besi Siku 40x40', unit: 'batang', qty: 80, unitPrice: 100000 },
    { code: 'BRG-013', purchaseInvoiceId: 2, name: 'Bearing SKF 6204', unit: 'pcs', qty: 100, unitPrice: 45000 },
    { code: 'BRG-014', purchaseInvoiceId: 2, name: 'V-Belt B-52', unit: 'pcs', qty: 40, unitPrice: 50000 },
  ]
  const items = features.inventoryItems
    ? [...BOR, ...LAIN].map((it, i) => ({ id: i + 1, ...it, subtotal: it.qty * it.unitPrice, qtyOut: 0 }))
    : []

  const jual = (i) => Math.round((items[i]?.unitPrice || 100000) * 2)
  const line = (id, idx, qty, terkirim) =>
    features.inventoryItems
      ? { id, itemId: items[idx].id, description: items[idx].name, unit: items[idx].unit, qty, unitPrice: jual(idx), unitCost: 0, qtyDelivered: terkirim }
      : { id, itemId: null, description: items.length ? items[idx].name : `Jasa pekerjaan ${idx + 1}`, unit: 'unit', qty, unitPrice: 300000 + idx * 50000, unitCost: 200000 + idx * 30000, qtyDelivered: terkirim }

  const salesOrders = []
  const deliveryNotes = []
  const salesInvoices = []
  const receivablePayments = []
  const billingLetters = []
  let sjId = 0
  let invId = 0
  let bayarId = 0

  // soBaru: belum dikirim sama sekali          -> Perlu Dikirim
  // soSebagian: kirim sebagian, SJ belum ditagih -> Perlu Dikirim + Perlu Diinvoice
  // soSiapTagih: terkirim penuh, SJ belum ditagih -> Perlu Diinvoice
  // soTempo: sudah ditagih, belum jatuh tempo   -> Perlu Ditagih
  // soCash: ditagih cash, belum dibayar         -> Perlu Ditagih
  // soTelat: sudah lewat jatuh tempo            -> Nunggak
  // soDp: belum dibayar, sudah telat           -> Nunggak
  // soLunas: lunas penuh                        -> Close, tidak di papan
  // soCancel: dibatalkan                        -> tidak di papan
  const RESEP = [
    { jenis: 'baru', cust: 1, umur: -2, term: ['tempo', 30, 1], baris: [[0, 4], [1, 4], [2, 2]] },
    { jenis: 'jadwalDp', cust: 4, umur: -1, term: ['dp', 30, 3, 0.3], baris: [[10, 6], [11, 10]] },
    { jenis: 'jadwalTempo', cust: 6, umur: -4, term: ['tempo', 30, 4], baris: [[12, 20]] },
    { jenis: 'sebagian', cust: 1, umur: -12, baris: [[0, 6, 2], [1, 6, 2], [2, 4, 0]] },
    { jenis: 'sebagian', cust: 5, umur: -9, baris: [[12, 20, 8], [13, 10, 0]] },
    { jenis: 'siapTagih', cust: 3, umur: -7, baris: [[3, 4], [4, 4]] },
    { jenis: 'siapTagih', cust: 7, umur: -5, baris: [[5, 2], [6, 2], [7, 2]] },
    { jenis: 'tempo', cust: 2, umur: -20, tempo: 30, baris: [[8, 5], [9, 5]] },
    { jenis: 'tempo', cust: 6, umur: -14, tempo: 45, baris: [[10, 4], [12, 12]] },
    { jenis: 'cash', cust: 4, umur: -6, term: ['full', 0, 1], baris: [[13, 6]] },
    { jenis: 'cash', cust: 7, umur: -3, baris: [[2, 3], [3, 3]] },
    { jenis: 'telat', cust: 2, umur: -75, tempo: 30, baris: [[0, 10], [1, 10]] },
    { jenis: 'telat', cust: 8, umur: -120, tempo: 30, baris: [[11, 15]] },
    { jenis: 'telat', cust: 5, umur: -50, tempo: 14, baris: [[4, 6], [5, 6]] },
    { jenis: 'dp', cust: 3, umur: -95, tempo: 30, baris: [[6, 8], [7, 8]] },
    { jenis: 'dp', cust: 6, umur: -40, tempo: 14, baris: [[8, 4]] },
    { jenis: 'lunas', cust: 1, umur: -60, tempo: 30, baris: [[9, 5]] },
    { jenis: 'lunas', cust: 2, umur: -35, baris: [[10, 3], [11, 4]] },
    { jenis: 'cancel', cust: 8, umur: -30, baris: [[12, 5]] },
  ]

  RESEP.forEach((r, i) => {
    const soId = i + 1
    const tglSo = d(r.umur)
    const penuh = ['siapTagih', 'tempo', 'cash', 'telat', 'dp', 'lunas'].includes(r.jenis)
    const lines = r.baris.map(([idx, qty, terkirim], k) =>
      line(k + 1, idx, qty, r.jenis === 'baru' || r.jenis === 'cancel' ? 0 : penuh ? qty : (terkirim ?? 0)),
    )
    const [tKind, tHari, tKali, tDpPorsi] = r.term || (r.tempo ? ['tempo', r.tempo, 1] : ['full', 0, 1])
    const nilaiSo = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0)
    // Porsi, bukan nominal tetap: nominal tetap bisa melampaui nilai SO.
    const tDp = tKind === 'dp' ? Math.round(nilaiSo * (tDpPorsi || 0.3) / 1000) * 1000 : 0
    const so = {
      id: soId, soNo: String(soId).padStart(3, '0'), soSeq: soId, customerId: r.cust,
      // Close = SO ditandai sudah faktur (aturan 2026-11-11). Setengah SO yang sudah
      // terkirim penuh diberi contoh sudah faktur, sama dengan status faktur invoicenya.
      orderDate: tglSo, status: r.jenis === 'cancel' ? 'cancel' : penuh && i % 2 ? 'close' : 'open',
      fakturStatus: features.ppn && penuh && i % 2 ? 'sudah' : 'belum',
      poNo: i % 3 === 0 ? `PO-${1200 + i}` : '', note: '', lines,
      paymentTerm: tKind, tempoDays: tHari, cicilanCount: tKali, dpAmount: tDp || 0,
    }
    salesOrders.push(so)

    // SO berjadwal: tagihannya terbit dari kesepakatan, bukan dari surat jalan.
    if (r.jenis === 'jadwalDp' || r.jenis === 'jadwalTempo') {
      const nilai = nilaiSo
      const dpNom = tKind === 'dp' ? tDp : 0
      const dasar = Math.floor((nilai - dpNom) / tKali)
      const bagian = []
      if (dpNom) bagian.push({ kind: 'dp', label: `DP atas SO ${so.soNo}`, nilai: dpNom, hari: 0 })
      for (let k = 0; k < tKali; k += 1) {
        bagian.push({
          kind: 'cicilan',
          label: `Cicilan ${k + 1} / ${tKali} atas SO ${so.soNo}`,
          nilai: k === 0 ? dasar + (nilai - dpNom - dasar * tKali) : dasar,
          hari: tHari * (k + 1),
        })
      }
      bagian.forEach((b, k) => {
        const ppnB = features.ppn ? Math.round(b.nilai * 0.11) : 0
        salesInvoices.push({
          id: ++invId, invoiceNo: docNumber(soId, 'NS', tglSo, k ? String.fromCharCode(65 + k) : ''),
          customerId: r.cust, salesOrderId: soId, invoiceDate: tglSo,
          fakturStatus: features.ppn ? 'belum' : 'tanpa', fakturNo: '',
          paymentType: b.hari > 0 ? 'tempo' : 'cash',
          dueDate: b.hari > 0 ? d(r.umur + b.hari) : '',
          deliveryNoteIds: [], scheduleKind: b.kind, scheduleLabel: b.label,
          ppnEnabled: features.ppn, dpp: b.nilai, ppn: ppnB, total: b.nilai + ppnB, note: '',
        })
      })
      // DP-nya sudah dibayar, cicilannya belum.
      if (dpNom) {
        const invDp = salesInvoices.at(-1 - tKali)
        receivablePayments.push({ id: ++bayarId, salesInvoiceId: invDp.id, paidAt: d(r.umur + 1), amount: invDp.total, method: 'transfer', cashAccountId: 2, note: 'DP' })
      }
      return
    }

    if (r.jenis === 'baru' || r.jenis === 'cancel') return

    // Surat jalan: satu tahap untuk yang sebagian, dua tahap untuk yang penuh & banyak baris.
    const terkirimLines = lines.filter((l) => l.qtyDelivered > 0)
    if (!terkirimLines.length) return
    const tglSj = d(r.umur + 2)
    const sjA = {
      id: ++sjId, sjNo: docNumber(soId, 'SJ', tglSj, 'A'), salesOrderId: soId, batchNo: 1, deliveredAt: tglSj,
      note: '',
      lines: terkirimLines.map((l) => ({ salesOrderLineId: l.id, qty: l.qtyDelivered })),
    }
    deliveryNotes.push(sjA)
    if (r.jenis === 'siapTagih' || r.jenis === 'sebagian') return

    const tglInv = d(r.umur + 3)
    const dpp = sjA.lines.reduce((a, dl) => {
      const l = lines.find((x) => x.id === dl.salesOrderLineId)
      return a + dl.qty * l.unitPrice
    }, 0)
    const ppn = features.ppn ? Math.round(dpp * 0.11) : 0
    const inv = {
      id: ++invId, invoiceNo: docNumber(soId, 'NS', tglInv), customerId: r.cust, salesOrderId: soId,
      invoiceDate: tglInv, fakturStatus: features.ppn ? (i % 2 ? 'sudah' : 'belum') : 'tanpa', fakturNo: '',
      paymentType: r.tempo ? 'tempo' : 'cash', dueDate: r.tempo ? d(r.umur + 3 + r.tempo) : '',
      deliveryNoteIds: [sjA.id], ppnEnabled: features.ppn, dpp, ppn, total: dpp + ppn, note: '',
    }
    salesInvoices.push(inv)

    // Lock payment (2026-11-11): tidak ada lagi pembayaran sebagian. Resep 'dp'
    // sekarang berarti sudah telat dan belum dibayar sama sekali.
    if (r.jenis === 'lunas') {
      receivablePayments.push({ id: ++bayarId, salesInvoiceId: inv.id, paidAt: d(r.umur + 25), amount: inv.total, method: 'transfer', cashAccountId: 2, note: 'Pelunasan' })
    }
  })

  // Surat tagihan untuk dua invoice yang paling lama nunggak.
  const nunggakLama = salesInvoices
    .filter((inv) => inv.paymentType === 'tempo' && inv.dueDate && inv.dueDate < d(0))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 2)
  nunggakLama.forEach((inv, k) => {
    const tgl = d(-7 - k)
    const cust = customers.find((c) => c.id === inv.customerId)
    billingLetters.push({
      id: k + 1,
      letterNo: docNumber(Number(String(cust.code).split('-').at(-1)), 'INV-SP', tgl),
      customerId: inv.customerId, issuedAt: tgl, note: 'Mohon pembayaran segera',
      invoices: [{ salesInvoiceId: inv.id, invoiceNo: inv.invoiceNo, invoiceDate: inv.invoiceDate, dueDate: inv.dueDate, total: inv.total, outstandingSnapshot: inv.total }],
      total: inv.total,
    })
  })

  // qtyOut barang disetarakan dengan yang sudah dikirim, supaya sisa stok benar.
  deliveryNotes.forEach((sj) => {
    const so = salesOrders.find((s) => s.id === sj.salesOrderId)
    sj.lines.forEach((dl) => {
      const l = so.lines.find((x) => x.id === dl.salesOrderLineId)
      const item = items.find((it) => it.id === l?.itemId)
      if (item) item.qtyOut += dl.qty
    })
  })

  return {
    users, customers, suppliers, purchaseInvoices, items, purchasePayments,
    salesOrders, deliveryNotes, salesInvoices, receivablePayments, billingLetters,
    cashAccounts: CASH_ACCOUNTS.map((a) => ({ ...a })),
    counters: { [`SO-${new Date().getFullYear()}`]: salesOrders.length },
  }
}
