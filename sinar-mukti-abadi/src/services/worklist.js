import { db } from './db'
import {
  lineRemaining, uninvoicedDeliveryNotes, salesInvoiceRows,
  customerOf, soTotal, soProgress, billingLettersOfInvoice,
} from './sales'
import { today } from '@/shared/utils/format'

// Papan kerja admin: "apa yang perlu dikerjakan sekarang".
//
// Dua kolom pertama soal SO, dua kolom terakhir soal invoice. Yang saling eksklusif
// adalah PEKERJAANNYA, bukan ordernya: satu SO sengaja boleh muncul di Perlu Dikirim
// dan Perlu Diinvoice sekaligus, karena "kirim sisanya" dan "invoice SJ yang sudah
// siap" dua pekerjaan berbeda yang dua-duanya benar.
//
// Jaminan yang dijaga assert di selfcheck.mjs: tidak ada pekerjaan yang hilang —
// setiap invoice belum lunas selalu ada di Perlu Ditagih atau Nunggak.

function hariSejak(dateStr) {
  const ms = Date.now() - new Date(dateStr + 'T00:00:00').getTime()
  return Math.max(Math.floor(ms / 86400000), 0)
}

// Penjagaan dueDate wajib: '' < today() bernilai true dalam perbandingan string,
// jadi tanpa ini invoice tempo tanpa jatuh tempo salah masuk Nunggak.
function lewatJatuhTempo(inv) {
  return inv.paymentType === 'tempo' && Boolean(inv.dueDate) && inv.dueDate < today()
}

function urutTanggal(a, b) {
  return String(a).localeCompare(String(b))
}

function kartuSo(so) {
  return {
    kind: 'so',
    id: so.id,
    soNo: so.soNo,
    customerName: customerOf(so)?.name || '-',
    nilai: soTotal(so),
    sisaQty: (so.lines || []).reduce((acc, l) => acc + lineRemaining(l), 0),
    sjSiap: uninvoicedDeliveryNotes(so.id).length,
    percent: soProgress(so).percent,
    kosong: !(so.lines || []).length,
  }
}

function kartuInvoice(inv) {
  // Riwayat surat tagihan tidak menyaring apa pun, hanya jadi keterangan.
  const terakhirDitagih = billingLettersOfInvoice(inv.id)
    .map((l) => l.issuedAt)
    .sort()
    .at(-1)
  return {
    kind: 'invoice',
    id: inv.id,
    invoiceNo: inv.invoiceNo,
    customerName: inv.customerName,
    outstanding: inv.outstanding,
    dueDate: inv.dueDate || '',
    paymentType: inv.paymentType,
    hariTelat: lewatJatuhTempo(inv) ? hariSejak(inv.dueDate) : 0,
    sudahDitagihSejak: terakhirDitagih ? hariSejak(terakhirDitagih) : null,
  }
}

export function worklist() {
  const soAktif = db.salesOrders.filter((so) => so.status !== 'cancel')
  // Syaratnya sisa tagihan > 0, bukan status !== 'lunas'. computePaymentStatus
  // mengembalikan 'belum' kalau belum ada pembayaran — termasuk saat tidak ada yang
  // terutang (invoice bernilai nol). Tanpa penjagaan ini kartunya nyangkut di Perlu
  // Ditagih selamanya: Terima Bayar menolak nominal nol maupun yang melebihi sisa,
  // jadi tidak ada jalan keluar dari dalam aplikasi. Ini tidak menyembunyikan
  // pekerjaan — sisa nol berarti memang tidak ada yang perlu ditagih.
  const belumLunas = salesInvoiceRows().filter((r) => r.outstanding > 0)

  const nunggak = belumLunas
    .filter(lewatJatuhTempo)
    .map(kartuInvoice)
    .sort((a, b) => b.hariTelat - a.hariTelat)

  return {
    dikirim: soAktif
      .filter((so) => so.status === 'open' && (!(so.lines || []).length || so.lines.some((l) => lineRemaining(l) > 0)))
      .sort((a, b) => urutTanggal(a.orderDate, b.orderDate))
      .map(kartuSo),

    diinvoice: soAktif
      .filter((so) => uninvoicedDeliveryNotes(so.id).length > 0)
      .sort((a, b) => urutTanggal(a.orderDate, b.orderDate))
      .map(kartuSo),

    // Belum lewat jatuh tempo. Yang paling dekat jatuh temponya di atas;
    // yang tanpa jatuh tempo (cash) paling atas karena '' selalu terurut lebih awal.
    ditagih: belumLunas
      .filter((inv) => !lewatJatuhTempo(inv))
      .map(kartuInvoice)
      .sort((a, b) => urutTanggal(a.dueDate, b.dueDate)),

    // Sudah lewat jatuh tempo. Paling lama telat di atas.
    nunggak,

    // Aturan 2026-11-11: dashboard menampilkan nunggak per customer ("nunggak 3x"),
    // dan ditagih dengan SATU surat tagihan berisi semua nota telatnya.
    nunggakCustomer: kelompokCustomer(nunggak, belumLunas),
  }
}

function kelompokCustomer(nunggak, rows) {
  const per = new Map()
  nunggak.forEach((c) => {
    const customerId = rows.find((r) => r.id === c.id)?.customerId
    const k = per.get(customerId) || {
      kind: 'customer', id: customerId, customerName: c.customerName,
      jumlahNunggak: 0, outstanding: 0, hariTelat: 0, invoiceIds: [], invoiceNos: [], sudahDitagihSejak: null,
    }
    k.jumlahNunggak += 1
    k.outstanding += c.outstanding
    k.hariTelat = Math.max(k.hariTelat, c.hariTelat)
    k.invoiceIds.push(c.id)
    k.invoiceNos.push(c.invoiceNo)
    if (c.sudahDitagihSejak !== null) {
      k.sudahDitagihSejak = k.sudahDitagihSejak === null ? c.sudahDitagihSejak : Math.min(k.sudahDitagihSejak, c.sudahDitagihSejak)
    }
    per.set(customerId, k)
  })
  return [...per.values()].sort((a, b) => b.hariTelat - a.hariTelat)
}
