# HANDOFF — konteks untuk AI/developer berikutnya

Ditulis 2026-12-04. Baca ini dulu, lalu `README.md`. Semua aturan di bawah berasal dari customer/owner; sampel customer (Excel/print) adalah sumber kebenaran.

## Proyek
- ERP internal **CV Sinar Mukti Abadi (SMA)** dan **CV Sinar TEKNINDO (ST)** dari satu codebase. Vue 3 + Pinia + Tailwind, data di MySQL via `api/index.php` (PHP+PDO).
- Beda perusahaan hanya di `src/config/company.js` (`VITE_COMPANY=st`). `npm run build` → `dist/` (SMA), `npm run build:st` → `dist-st/` (ST, DB `muktiaba_st`).
- Logika bisnis tetap di browser (`src/services/*`); `src/services/db.js` diff baris dan POST `?r=sync`. Hanya role `admin` boleh menulis (owner read-only) → last-write-wins aman. Jika ada role penulis kedua, tinjau ulang (id/counter dibuat di client).
- Tes: `npm run check` (selfcheck.mjs, assertion seluruh alur). Wajib hijau sebelum deploy.
- Lokal: Laragon MySQL db `sma_local`, `php -S 127.0.0.1:8090 -t .` + proxy vite `/api`, atau `npm run demo`.

## Aturan bisnis
- **User level hanya 2**: Owner (lihat angka omzet/margin/piutang) dan Admin (tanpa kartu metrik, hanya daftar aksi: belum bayar, telat bayar, SO belum terpenuhi).
- **Satu pekerjaan satu halaman**: detail SO adalah hub — buat SJ, buat invoice, terima bayar lewat modal (langkah "1.", "2.", "3."). Setiap baris tabel punya tombol "Buka"/"Buka / Cetak" eksplisit.
- **Alur**: SO (customer, Up/PIC, tanggal, no SO, banyak baris qty+harga) → surat jalan sekaligus/bertahap (A/B/C) → invoice → pembayaran.
- **Status SO** open/close/cancel, terpisah dari status bayar (pending / belum bayar / sudah dibayar).
  - SMA: Close = admin tekan **Sudah Faktur** (faktur pajak) di kartu "Informasi Order", hanya bila semua barang sudah terkirim. Semua invoice SO menyalin status faktur (`setSoFaktur`). Buka kembali SO → faktur belum.
  - ST (non-PPN): tanpa langkah faktur; Close = terkirim semua + semua SJ sudah dinota. `setSoFaktur` ditolak.
- **PPN**: penjualan SMA selalu 11%, ST 0 (`features.ppn`). Pembelian: PPN 11% bila supplier dicentang "Kena PPN". `ppnEnabled` dari payload diabaikan.
- **Penomoran**: SO nomor urut (001…). SJ `0471A/SJ/SMA/XI/26` (selalu ada huruf tahap, bulan romawi, tahun 2 digit). Invoice `0471/NS/SMA/XI/26` tanpa huruf walau SJ bertahap; invoice ke-2 pada SO yang sama dapat B, C… Surat tagihan `007/INV-SP/SMA/X/26` (007 dari kode customer). Belum dikonfirmasi: nomor awal go-live, arti "Nominal Valid".
- SJ tanpa harga; invoice/nota memuat harga, PPN, terbilang.
- **Stok**: barang bernama sama terakumulasi di pilihan SO; SJ ambil stok FIFO antar lot; deteksi nama mirip (pilihan A/B/barang beda); modal laba per lot asal stok.
- Penanda tangan: SJ semua = Reza (`sjSigner`); nota SMA = Andreas Purwanto; nota ST = Niken Pangastuti (`notaSigner`) + rekening BCA di `notaTransfer`.

## Hosting & deploy
- IDCloudHost, server `iix1536.idcloudhost.com`, cPanel user `muktiaba`, akses via MCP `webpros-mcp` (cek `list_domains` dulu — login yang sama bisa masuk akun lain, puraoffset.com).
- SMA: `/home/muktiaba/public_html` (muktiabadi.id). ST: `/home/muktiaba/teknindo.muktiabadi.id`. Masing-masing punya `api/` + `api/config.local.php` (tidak di git). Setup sekali: `php api/setup.php <adminpass>`.
- PHP: CloudLinux Select PHP 8.5 dengan pdo/nd_pdo_mysql/mysqlnd/mbstring; vhost "inherit".
- Upload: `fileman-upload_files` → uploadUrl (~30 menit), curl POST per file, `index.html` terakhir, hanya file yang beda. Pangkas aset: upload ke `assets-new`, rename swap, verifikasi, hapus `assets-old`.
- **Verifikasi dengan bandingkan isi** (`curl -s URL | cmp - file`), bukan status HTTP (fallback SPA selalu 200).
- Server lama `server4.hostdata.id`/mavyware: usang, jangan deploy ke sana. Kredensial tidak pernah disimpan di repo.
- Preferensi user: setelah build + check lulus, deploy langsung tanpa bertanya. Commit hanya bila diminta.

## Status terakhir (commit ini)
Perubahan yang ikut di-commit bersama file ini:
- Invoice: field "Kepada" manual (`kepada`, `penerima`, `alamat`; kosong = data customer).
- Tata letak nota ST mengikuti sheet 2 SAMPLE NOTA SMA ST.xls (logo, tanpa subtotal/PPN, transfer BCA, TTD Niken); baris "No Faktur Pajak" dihapus dari nota SMA.
- Data perusahaan ST (alamat Colomadu, kota Karanganyar), `sjSigner` Reza.
- Nota pembelian: ganti nama barang per lot (konfirmasi bila sudah ada stok keluar, saran nama mirip).
- Aturan close ST tanpa faktur + assertion di selfcheck.
- `npm run check` hijau pada 2026-12-04. Status deploy perubahan ini: belum dicek di sesi ini.
