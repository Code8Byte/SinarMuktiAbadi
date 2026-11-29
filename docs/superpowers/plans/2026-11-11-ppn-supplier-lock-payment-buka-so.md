# PPN Supplier, Kunci Pembayaran, Buka Kembali SO, Dua Status SO — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Empat perubahan perilaku pada aplikasi SMA sesuai rancangan, lalu rilis ke sinarmuktiabadi.my.id.

**Architecture:** Semua aturan di `src/services/sales.js` dan `src/services/purchasing.js`; tampilan hanya memanggil layanan. Uji di `selfcheck.mjs` (`npm run check`). Tanpa menaikkan kunci penyimpanan `erp.sma.v5`.

**Tech Stack:** Vue 3, Pinia, Vite, Tailwind; Node untuk selfcheck.

**Spec:** `docs/superpowers/specs/2026-11-11-ppn-supplier-lock-payment-buka-so-design.md`

## Global Constraints

- Folder kerja: `sinar-mukti-abadi/` saja (Sinar Tekindo tidak disentuh).
- Kunci penyimpanan tetap `erp.sma.v5`; penanda baru punya nilai bawaan saat dibaca.
- Teks antarmuka bahasa Indonesia, kelas dan komponen yang sudah ada (`StatusBadge`, `AppModal`, `btn-*`).
- Hak akses: undo = `so.edit`; pembayaran = `receivable.record`.
- Pemilik tidak meminta commit; perubahan dibiarkan di working tree kecuali diminta.

## Review Focus

1. Invoice lama yang sudah dibayar sebagian: sisa tagihannya harus bisa dibayar pas, bukan terkunci (Task 2).
2. SO berjadwal yang dibuka kembali: jadwal harus bisa diterbitkan ulang (Task 3).
3. SO berstatus `close` yang dibuka kembali kembali `open` dan status pembayarannya `pending` (Task 3).
4. Supplier lama tanpa `kenaPpn` tetap kena PPN (Task 4).
5. Pembayaran lintas SO di antara dua jumlah sah ditolak dengan pesan berisi nominal sah (Task 2).

---

### Task 1: Status SO baru dan status pembayaran

**Files:** `src/services/sales.js`, `src/services/db.js` (panggil sinkron ulang saat muat — lewat `main.js` agar tidak ada impor melingkar), `src/main.js`, `src/services/seed.js`, `src/shared/components/StatusBadge.vue`, `src/features/sales/SalesOrderListView.vue`, `src/features/sales/SalesOrderDetailView.vue`, `src/features/sales/components/SoPipeline.vue`, `selfcheck.mjs`

**Interfaces — Produces:**
- `syncSoStatus(soId)`: `close` bila `soBilling(so).tertagih`, selain itu `open`; `cancel` tidak disentuh.
- `soPaymentStatus(so) -> 'pending' | 'belum_bayar' | 'sebagian' | 'sudah_dibayar' | null` (`null` untuk cancel).
- `syncAllSoStatus()`: memanggil `syncSoStatus` untuk semua SO.

- [ ] Ganti asersi lama di `selfcheck.mjs` (baris 50–63, 93–97, 253–261) dengan: SO terinvoice penuh belum bayar = `close` + `belum_bayar`; bayar sebagian lewat invoice kedua = `sebagian`; lunas = `sudah_dibayar`; hapus pembayaran tetap `close`; hanya SO = `open` + `pending`; kirim sebagian belum invoice = `open` + `pending`; jadwal lunas tapi barang belum terkirim = `open` + `sudah_dibayar`; cancel = `null`.
- [ ] Jalankan `npm run check` — gagal pada asersi baru.
- [ ] Implementasi layanan; seed: status = `cancel` / `close` bila `penuh` / `open`; `main.js` memanggil `syncAllSoStatus()` sebelum mount.
- [ ] UI: lencana `pending`/`belum_bayar`/`sebagian`/`sudah_dibayar` di `StatusBadge`; kolom "Pembayaran" + filter di daftar SO; lencana kedua di detail; teks Close di pipeline dan subjudul daftar SO.
- [ ] `npm run check` lulus.

### Task 2: Kunci pembayaran kurang

**Files:** `src/services/sales.js`, `src/features/sales/components/ReceivablePaymentModal.vue`, `src/services/seed.js`, `selfcheck.mjs`

**Interfaces — Produces:** `nominalSahSo(soId) -> number[]` (jumlah kumulatif sisa invoice berurutan jatuh tempo).

- [ ] Uji: bayar kurang dari sisa invoice ditolak, pesan memuat sisa; pas diterima; lintas SO: nominal = kumulatif ke-1 / ke-2 diterima, di antaranya ditolak dengan pesan memuat nominal sah; invoice dengan pembayaran sebagian lama dibayar pas sisanya diterima. Ubah uji lama "bayar sebagian" lintas invoice (baris ~279–285) menjadi DP + cicilan pertama utuh.
- [ ] `npm run check` gagal.
- [ ] Implementasi; modal mode SO menampilkan tombol nominal cepat dari `nominalSahSo`.
- [ ] Seed: pembayaran `dp` 30% dihapus (invoice jadi belum bayar), `lunas` jadi satu pembayaran penuh. Uji seed: setiap pembayaran seed sama dengan total invoicenya.
- [ ] `npm run check` lulus.

### Task 3: Buka kembali SO

**Files:** `src/services/sales.js`, `src/features/sales/SalesOrderDetailView.vue`, `src/features/sales/BillingLetterDetailView.vue`, `selfcheck.mjs`

**Interfaces — Produces:**
- `rincianBukaKembali(soId) -> { invoices: [{invoiceNo,total,fakturStatus,fakturNo}], payments: [{paidAt,amount,bukti:boolean,invoiceNo}], letters: [letterNo] }`
- `bukaKembaliSo(soId) -> { ok, message?, invoiceCount, paymentCount }`; menolak SO tidak ada / `cancel` / tanpa invoice.

- [ ] Uji: setelah buka kembali, invoice dan pembayaran SO hilang, surat jalan dan `qtyDelivered` dan `qtyOut` tetap, SO `open` + `pending`, `saveSalesOrder` dengan harga baru berhasil dan `deliveryNoteValue` ikut harga baru, invoice dari SJ bisa dibuat ulang; surat tagihan tetap ada dan barisnya `dibatalkan: true`; SO berjadwal: jadwal bisa diterbitkan ulang.
- [ ] `npm run check` gagal.
- [ ] Implementasi layanan; tombol "Buka kembali SO" di header detail SO (bila `can('so.edit')`, bukan cancel, ada invoice) membuka `AppModal` berisi rincian dan tombol "Hapus invoice & buka SO"; baris surat tagihan dibatalkan diberi keterangan.
- [ ] `npm run check` lulus.

### Task 4: PPN ikut supplier

**Files:** `src/services/purchasing.js`, `src/features/master/SupplierListView.vue`, `src/features/purchasing/PurchaseInvoiceListView.vue`, `src/features/purchasing/ItemEntryView.vue`, `src/services/seed.js`, `selfcheck.mjs`

**Interfaces — Produces:** `supplierKenaPpn(supplier) -> boolean` (`kenaPpn !== false`).

- [ ] Uji: supplier `kenaPpn:false` → invoice ppn 0; supplier tanpa field → ppn 11%; penjualan tetap 11%.
- [ ] `npm run check` gagal.
- [ ] Implementasi; form supplier kotak centang (bawaan tercentang) + kolom PPN; form invoice supplier menampilkan "PPN 11% (ikut supplier)" / "Tanpa PPN" dan pratinjau ikut supplier; Input Barang menampilkan PPN dan total untuk invoice terpilih. Seed: SUP-002 `kenaPpn:false`, invoice-nya ppn 0.
- [ ] `npm run check` lulus.

### Task 5: Verifikasi dan rilis

- [ ] `npm run check` dan `npm run build` lulus.
- [ ] Uji browser lokal (`npm run preview`): daftar SO dua status, buka kembali SO, bayar kurang ditolak, supplier non-PPN.
- [ ] Unggah `dist/` lewat FTPS ke `server4.hostdata.id`, hapus aset lama, cek situs live.
