# Alur Pembelian ikut Excel customer, rekap .xlsx, dan tampilan lebih mudah

Tanggal: 2026-11-27 · Sumber: `SAMPLE RECAP PEMBELIAN.xlsx` dari customer

## Kenapa
Customer komplain alur pembelian masih salah: aplikasi belum mengikuti cara mereka mencatat di
Excel. Mereka juga minta rekap bisa diunduh, dan pengguna merasa tampilan ribet. Tujuannya
**mempermudah**, bukan mengurangi fitur.

## Tujuan
1. Alur pembelian sama dengan Excel: INVOICE → PEMBAYARAN → SUPPLIER (hutang per supplier) →
   DATABASE (DP-1..3, pelunasan, sisa) → KAS/BANK.
2. Rekap pembelian bisa diunduh sebagai **.xlsx asli berisi beberapa sheet** dengan kolom yang
   sama seperti Excel mereka.
3. Tampilan pembelian dan penjualan lebih mudah dipakai.

**Bukan tujuan:** mengubah logika penjualan (faktur = Close, lock payment, buka kembali SO tetap).
**Anti-tujuan:** membuang langkah atau data yang mereka pakai di Excel demi terlihat "simpel".

## Pendekatan download (dipilih: A)
- **A. .xlsx multi-sheet** (dipilih): kolom persis Excel, bisa lanjut dikerjakan di Excel. Butuh 1 library,
  dimuat hanya saat tombol unduh ditekan.
- B. CSV per rekap: ringan, tapi satu tabel per file dan format angka/tanggal sering rusak.
- C. .xls lama tanpa library: muncul peringatan format di Excel, membingungkan.

## Rancangan

### Data
- **Invoice supplier**: tambah `tempoDays` (angka hari, 0 = cash). `dueDate = invoiceDate + tempoDays`,
  dihitung otomatis. `paymentType` diturunkan: 0 hari = cash, >0 = tempo. Data lama: `tempoDays`
  dihitung dari selisih `dueDate − invoiceDate` (cash = 0).
- **Supplier**: tambah `bankAccount` (teks, contoh "BCA 891-504-7978 a.n Eko Setyawan").
- **Kas & Bank** (baru): daftar akun `{code, name, type}`. Isi awal sama seperti sheet KODE PEN:
  CASH-001 Cash Tunai, BRIA-001 Transfer Bank BRI-A, BCAN-001 Transfer Bank BCA-N. Bisa
  dikelola di menu Data.
- **Pembayaran hutang**: `cashAccountId` menggantikan `method`. Data lama: `cash` → CASH-001, sisanya
  tetap tampil dengan metode lamanya.
- **Keterangan pembayaran diisi otomatis**: kalau pembayaran menutup sisa = "Lunas", selain itu "DP-1",
  "DP-2", dst. menurut urutan. Pengguna tidak perlu mengetik.
- PPN tetap ikut supplier (keputusan 2026-11-11). Lock payment tetap: tidak boleh melebihi sisa.

### Halaman
- Menu **Pembelian jadi satu pintu** seperti Penjualan: daftar invoice → **Buka** → satu halaman
  berisi info nota, barang, pembayaran (urutan DP/Lunas), sisa, dan tombol langkah berikutnya.
  Menu "Input Barang" dihapus (rutenya dialihkan ke daftar invoice). Input banyak baris barang
  dipindah ke halaman invoice.
- Formulir invoice: urutan field mengikuti Excel (Tanggal, No. Nota, Supplier, Tempo [hari], Nilai).
  Jatuh tempo tampil sebagai teks hasil hitung.
- **Hutang per supplier** (pengganti halaman Hutang): satu baris per supplier, berisi jumlah invoice, total,
  dibayar, sisa, dan rekening. Klik baris untuk melihat invoicenya.
- Rekap Pembelian: tampilan tab DATABASE / Per Supplier / Kas & Bank, tombol **Unduh Excel**.

### File unduhan `rekap-pembelian-<periode>.xlsx`
| Sheet | Kolom |
|---|---|
| DATABASE | No, Supplier, No. Nota, Tgl Nota, Tempo, Tgl JT, Nominal, Nominal Valid, DP-1, Tgl DP1, DP-2, Tgl DP2, DP-3, Tgl DP3, Pelunasan, Tgl Pelunasan, Sisa, Keterangan |
| INVOICE | Tanggal, Bulan, Tahun, No. Invoice, Kode, Nama Supplier, Tempo, Nilai Invoice, Jatuh Tempo, Status |
| PEMBAYARAN | Tanggal, No. Invoice, Kode, Cash dan Bank, Ket, Jumlah |
| SUPPLIER | Kode, Nama, Rekening, U/P, Jumlah Invoice, Hutang, Pembayaran, Hutang Akhir |
| KAS BANK | Kode, Cash dan Bank, Type, Total |

Pembayaran ke-4 dan seterusnya (selain pelunasan) dijumlahkan ke DP-3 dan dicatat di Keterangan.
Angka disimpan sebagai angka dan tanggal sebagai tanggal, bukan teks.

### File unduhan `rekap-penjualan-<periode>.xlsx` (ikut `SAMPLE RECAP PENJUALAN.xlsx`)
| Sheet | Kolom |
|---|---|
| DATABASE | No, Customer, No. SO, Tgl SO, No Faktur, Tgl Faktur, Tempo, Tanggal JT, Nominal, Nominal Valid, DP-1, Tgl DP1, DP-2, Tgl DP2, DP-3, Tgl DP3, Pelunasan, Tgl Pelunasan, Sisa, Keterangan |
| INVOICE | Tanggal, Bulan, Tahun, No. Invoice, Kode, Nama Customer, Tempo, Nilai Invoice, Jatuh Tempo, Status |
| PEMBAYARAN | Tanggal, No. Invoice, Kode, Cash dan Bank, Keterangan, Jumlah |
| CUSTOMER | Kode, Nama Customer, Alamat, U/P, Jumlah Invoice, Piutang, Pembayaran, Piutang Akhir |
| KAS BANK | Kode, Cash dan Bank, Type, Total (penerimaan) |

Pembayaran piutang juga memilih akun Kas & Bank, dengan master yang sama seperti pembelian. Isi awal
ikut sampel penjualan: CASH-001, BRIA-001, BCAA-001, BPD-001, ditambah BCAN-001 dari sampel
pembelian. Data lama: `cash` → CASH-001, `transfer` → tampil "Transfer (lama)". Bukti transfer
tetap ada.

### Semua rekap: tanpa CSV, langsung unduh Excel
Tombol "Export CSV" di kelima laporan (Penjualan, Piutang, Pembelian, Hutang, Barang) diganti
**Unduh Excel**. Sekali tekan langsung mengunduh file .xlsx, tanpa dialog atau pilihan format.
Rekap Penjualan dan Pembelian berisi 5 sheet seperti di atas. Piutang, Hutang, dan Barang berisi
satu sheet sesuai tabel di layar. `csv.js` dihapus.

### Tampilan (pembelian + penjualan)
Prinsip yang dipakai di setiap halaman:
- satu tombol utama per halaman, yaitu langkah berikutnya
- istilah dari Excel customer (nota, tempo, DP, pelunasan)
- angka penting (sisa, jatuh tempo) besar di atas
- status dengan kata yang jelas, bukan kode
- formulir pendek, isian yang bisa dihitung tidak ditanyakan

Untuk penjualan: telusuri setiap halaman (daftar SO, halaman SO, modal invoice/pembayaran/surat tagihan),
lalu perbaiki yang melanggar prinsip itu. Logikanya tidak diubah.

## Keputusan saya (bisa dikoreksi)
- Library: `write-excel-file` (kecil, khusus menulis .xlsx, mendukung multi-sheet), di-import dinamis.
- Keterangan DP/Lunas otomatis, bukan diketik.
- Kas & Bank menjadi master data yang bisa ditambah, bukan daftar tetap.
- Satu master Kas & Bank dipakai bersama untuk penerimaan (penjualan) dan pengeluaran (pembelian).

## Untuk pembangun
Tata letak detail, kata-kata label, dan cara migrasi data lama di `seed.js`/db mengikuti pola yang sudah
ada (`main.js` menghitung ulang data lama saat dibuka). Tambah self-check di `selfcheck.mjs` untuk:
hitung jatuh tempo, label DP/Lunas, dan baris DATABASE.
