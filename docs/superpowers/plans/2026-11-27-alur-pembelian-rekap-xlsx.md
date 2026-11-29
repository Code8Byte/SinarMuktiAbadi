# Alur Pembelian + Rekap Excel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Pembelian mengikuti Excel customer. Semua rekap langsung terunduh sebagai .xlsx. Tampilan pembelian dan penjualan lebih mudah dipakai.
**Architecture:** Data tetap di `db` (localStorage). Logika rekap murni ada di `src/services/rekap.js` supaya bisa dites di `selfcheck.mjs`. Penulisan file ada di `src/shared/utils/excel.js` memakai `write-excel-file/browser`, di-import dinamis.
**Tech Stack:** Vue 3, Vite, Tailwind, write-excel-file.
**Spec:** `docs/superpowers/specs/2026-11-27-alur-pembelian-rekap-xlsx-design.md`

## Global Constraints
- Tidak ada lagi tombol/teks "Export CSV". Labelnya **Unduh Excel**, sekali klik langsung unduh.
- Angka berupa angka, tanggal berupa Date di .xlsx.
- Lock payment penjualan & pembelian tidak berubah. PPN pembelian ikut supplier.
- Kode kas awal: CASH-001 Cash Tunai (CASH), BRIA-001 Transfer Bank BRI (BRI-A), BCAA-001 Transfer Bank BCA (BCA-A), BPD-001 Transfer Bank BPD (BPD), BCAN-001 Transfer Bank BCA-N (BCA-N).

## Review Focus
- Data lama tanpa `tempoDays`/`cashAccountId` → dihitung/ditampilkan tanpa error ("Transfer (lama)").
- Invoice dengan >4 pembayaran → DP-3 menjumlah sisanya, kolom tidak bergeser.
- Pembayaran yang dihapus → label DP/Lunas dihitung ulang dari urutan, bukan disimpan.
- Rekap kosong (filter tanpa hasil) → tombol nonaktif.
- Supplier non-PPN → nilai invoice = DPP.

---

### Task 1: Master Kas & Bank + label pembayaran + baris rekap
**Files:** Create `src/services/rekap.js`, `src/features/master/CashAccountListView.vue`. Modify `src/services/db.js` (COLLECTIONS + `cashAccounts`, isi awal saat kosong), `src/services/seed.js`, `src/router/index.js`, `src/navigation/menu`, `selfcheck.mjs`.
**Produces:**
- `cashAccountOf(payment) -> {code,name,type}|null`, `cashAccountLabel(payment) -> string`
- `labelPembayaran(payments, total) -> Map<paymentId, 'DP-1'|'DP-2'|..|'Lunas'>` (urut paidAt lalu id; pembayaran yang membuat total bayar >= total = 'Lunas')
- `barisDatabase(total, payments) -> {nominalValid, dp1,tglDp1,dp2,tglDp2,dp3,tglDp3,pelunasan,tglPelunasan,sisa,ketTambahan}`
- `tempoHari(invoiceDate, dueDate) -> number`
- [ ] Test: 3 pembayaran 300/300/400 dari 1000 → DP-1, DP-2, Lunas. barisDatabase: dp1=300, dp2=300, pelunasan=400, sisa=0. 5 pembayaran tanpa lunas → dp3 = jumlah ke-3..5.
- [ ] Implement, lalu `npm run check` PASS.

### Task 2: Pembelian ikut Excel
**Files:** Modify `services/purchasing.js` (`tempoDays`, dueDate otomatis, `bankAccount` supplier, `cashAccountId` pembayaran), `PurchaseInvoiceListView.vue`, `PurchaseInvoiceDetailView.vue` (input barang banyak baris + pembayaran kas/bank + label DP/Lunas), `PayableListView.vue` (per supplier), `SupplierListView.vue` (rekening), router (item-entry → redirect), menu (hapus Input Barang). Delete `ItemEntryView.vue`.
- [ ] Test: savePurchaseInvoice tempoDays 30 dari 2026-01-05 → dueDate 2026-02-04, paymentType tempo; tempoDays 0 → cash, dueDate ''.
- [ ] Implement, check PASS, build PASS.

### Task 3: Unduh Excel di semua rekap
**Files:** Create `src/shared/utils/excel.js` (`unduhExcel(filename, sheets)`, `sheetDariKolom(name, columns, rows)`), `rekap.js` (`sheetsPembelian(filter)`, `sheetsPenjualan(filter)`). Modify 5 report views. Delete `csv.js`.
- [ ] Test: sheetsPembelian menghasilkan 5 sheet dengan header persis spec. Baris DATABASE dari seed cocok dengan barisDatabase.
- [ ] Implement, check PASS, build PASS.

### Task 4: Pembayaran piutang pakai Kas & Bank
**Files:** `ReceivablePaymentModal.vue`, tampilan pembayaran di SO/invoice detail.
- [ ] Pilih akun kas (default BRIA-001). Bukti transfer muncul kalau akun bukan CASH. Check & build PASS.

### Task 5: Penelusuran tampilan penjualan & pembelian
- [ ] Jalankan app, tangkap layar setiap halaman, perbaiki yang melanggar prinsip spec (satu tombol utama, istilah Excel, angka penting di atas). Logika tidak diubah.
