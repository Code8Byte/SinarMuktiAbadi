# Rancangan: PPN ikut supplier, kunci pembayaran kurang, buka kembali SO, dan dua status SO

Aplikasi: `sinar-mukti-abadi`. Ukuran: perubahan sedang, empat bagian. Status: menunggu persetujuan pemilik.

**Perubahan aturan.** Bagian 1 dan 4 membalik dua aturan yang disepakati dengan customer pada 6 sampai 7 November 2026: Close dulu berarti lunas, dan PPN dulu tidak boleh dipilih per dokumen. Pemilik menetapkan aturan baru pada 11 November 2026.

## Maksud dan alasan

Admin CV Sinar Mukti Abadi meminta empat hal:

1. PPN 11% pada pembelian tidak lagi dipaksakan ke semua supplier. Supplier yang dicentang "Kena PPN 11%" otomatis kena PPN pada invoice pembeliannya; yang tidak dicentang tidak kena. SO dan invoice penjualan tetap selalu 11%.
2. Pembayaran customer yang nominalnya kurang dari tagihan harus ditolak ("lock payment").
3. Harga barang kadang berubah setelah SO jadi. Admin butuh tombol untuk mundur ke tahap surat jalan supaya SO bisa diubah, walau invoice sudah ada. Invoice terhapus otomatis.

4. Status SO dipisah dua. **Status SO**: Open, Close, Cancel. Close berarti sudah diinvoice (barang terkirim penuh dan semua tagihannya sudah terbit); belum diinvoice berarti Open. **Status pembayaran** di sebelahnya: Pending bila SO masih tahap SO atau surat jalan (belum ada invoice), lalu Belum Bayar, Sebagian, atau Sudah Dibayar setelah ada invoice. Pembayaran sering datang belakangan, jadi SO boleh Close sementara belum dibayar.

Alasan pemilik untuk bagian 3: tombol ini dipakai saat masih ragu. Invoice yang sudah dicetak dianggap final, jadi praktis tidak akan sempat dibayar.

## Tujuan

- Supplier punya penanda PPN, dan invoice supplier mengikutinya.
- Pembayaran customer hanya diterima bila pas melunasi tagihan.
- Satu tombol di halaman SO membuka kembali SO sehingga harga dan baris bisa diubah, lalu tagihan dibuat ulang.
- Setiap SO menampilkan dua status berdampingan: status SO (Open, Close, Cancel) dan status pembayaran (Pending, Belum Bayar, Sebagian, Sudah Dibayar).

## Bukan tujuan

- Tidak ada pilihan PPN pada SO atau invoice penjualan.
- Pembayaran hutang ke supplier tidak diubah: tetap boleh sebagian.
- Tidak ada modul saldo kas.
- Tidak ada log audit penghapusan (lihat Risiko).
- Tidak ada persetujuan berjenjang untuk undo.

## Anti-tujuan (dianggap gagal walau secara teknis jalan)

- Undo meninggalkan pembayaran yatim, atau SO tersangkut berstatus `close` padahal invoicenya sudah dihapus.
- Status pembayaran dan status SO saling bertentangan (misalnya SO Open tetapi status pembayaran "Sudah Dibayar" tanpa ada invoice).
- Undo menghapus surat jalan atau mengubah stok barang.
- Konfirmasi undo tidak menyebut nominal pembayaran dan nomor faktur pajak yang akan hilang.
- Perubahan ini menghapus data yang sudah ada di browser pemakai (lihat Batasan).

## Batasan

- Semua tetap di sisi klien (localStorage). Kunci penyimpanan `erp.sma.v5` **tidak dinaikkan**, karena itu menghapus data semua browser pemakai. Penanda baru diberi nilai bawaan saat dibaca.
- Hanya dua level pengguna. Aksi undo mengikuti hak `so.edit` (Administrator saja; Owner tidak punya).
- Satu pekerjaan satu halaman: undo ada di halaman detail SO, bukan halaman terpisah.
- Bahasa antarmuka Indonesia, gaya yang sama dengan halaman yang ada.

## Pendekatan yang dipertimbangkan

**Bagian 3 (buka kembali SO).** Dua pilihan nyata:

1. Dijaga: undo ditolak bila ada pembayaran atau faktur pajak berstatus "sudah".
2. **Dipilih pemilik: hapus semua otomatis** (invoice, pembayaran, status faktur) setelah satu konfirmasi yang merinci isinya. Ditolak: pilihan 1, karena pemilik memakai undo sebelum invoice final dan tidak mau terhalang.
3. Ubah harga langsung di invoice tanpa menghapus. Ditolak: bertentangan dengan permintaan (invoice terhapus otomatis).

**Bagian 2 (kunci pembayaran).** Pembayaran harus pas, bukan "minimal". Pembayaran lebih tetap ditolak seperti sekarang. Pembayaran lebih awal tetap boleh selama pas.

**Bagian 1 (PPN).** PPN dihitung di invoice supplier, tempat total hutang dihitung. Input Barang hanya menaruh barang ke invoice, jadi ia menampilkan jumlah barang beserta PPN sebagai keterangan, bukan menghitung hutang.

## Rancangan per bagian

### 1. PPN ikut supplier (pembelian)

- Koleksi `suppliers` mendapat `kenaPpn` (logika). Dibaca sebagai benar bila kosong, sehingga supplier yang sudah ada tidak berubah perilakunya.
- Form supplier: kotak centang "Kena PPN 11%".
- `savePurchaseInvoice`: `ppnEnabled` diambil dari `kenaPpn` supplier, bukan dari `features.ppn`. Pratinjau di form invoice supplier menampilkan "PPN 11% (ikut supplier)" atau "Tanpa PPN".
- Input Barang: untuk invoice terpilih, tampilkan jumlah barang, PPN, dan total (keterangan saja).
- `features.ppn` tetap berlaku untuk penjualan. Laporan penjualan tidak berubah.
- Invoice lama tidak dihitung ulang. Invoice yang diubah dihitung ulang memakai penanda supplier saat itu.

### 2. Kunci pembayaran kurang (penjualan)

- `recordReceivablePayment`: nominal harus sama persis dengan sisa tagihan invoice. Selain itu ditolak dengan pesan yang menyebut nominal yang diterima.
- `recordPaymentAcrossSo`: pembayaran dialokasikan seperti sekarang (jatuh tempo terdekat dulu), tetapi total harus sama dengan jumlah sisa tagihan satu atau lebih invoice **utuh** berurutan dari yang pertama. Kalau tidak, ditolak dengan pesan yang menyebut nominal sah terdekat (misalnya sampai cicilan 1, sampai cicilan 2).
- Modal pembayaran: nominal terisi otomatis dengan sisa tagihan. Pada mode seluruh SO, tampilkan nominal sah sebagai pilihan cepat.
- Pembayaran sebagian yang sudah ada di data lama dibiarkan. Sisa tagihannya tetap harus dibayar pas.
- Data contoh (`seed.js`) dan `selfcheck.mjs` disesuaikan: pembayaran sebagian di data contoh diganti pembayaran pas.

### 3. Buka kembali SO

- Tombol "Buka kembali SO" di halaman detail SO. Tampil bila SO tidak `cancel`, sudah punya invoice, dan pengguna punya `so.edit`.
- Konfirmasi di dalam halaman (bukan dialog browser) merinci: jumlah invoice yang dihapus, setiap pembayaran (tanggal, nominal, ada atau tidaknya bukti), nomor faktur pajak berstatus "sudah", dan surat tagihan yang memuat invoice itu.
- Fungsi layanan baru `bukaKembaliSo(soId)`:
  - menghapus semua `receivablePayments` milik invoice SO itu,
  - menghapus semua `salesInvoices` SO itu (termasuk invoice jadwal),
  - **tidak** menyentuh `deliveryNotes`, `qtyDelivered`, dan `items.qtyOut`,
  - pada `billingLetters` yang memuat invoice itu, baris isinya diberi tanda `dibatalkan` dan tetap tersimpan sebagai riwayat (nomor, tanggal, total sudah tersalin di baris itu),
  - memanggil `syncSoStatus`, sehingga SO yang tadinya `close` kembali `open`,
  - mengembalikan ringkasan yang dihapus untuk ditampilkan sebagai pemberitahuan.
- Setelah itu aturan edit SO yang ada berlaku: harga dan baris bisa diubah; qty tidak boleh di bawah yang sudah terkirim. Invoice dibuat ulang dari surat jalan, atau untuk SO berjadwal lewat "Terbitkan Jadwal".
- Papan kerja admin otomatis memunculkan SO itu di Perlu Diinvoice, karena sudah dihitung dari data.

### 4. Status SO dan status pembayaran

- **Status SO** tetap disimpan di `so.status`. Aturan `syncSoStatus` berubah: `cancel` tetap; `close` bila barang terkirim penuh, semua surat jalan sudah diinvoice (atau jadwal tagihan sudah terbit), dan ada minimal satu invoice; selain itu `open`. Dengan kata lain `close` = `soBilling(so).tertagih`. Pembayaran tidak lagi memengaruhi status SO.
- **Status pembayaran** dihitung dari invoice dan pembayaran, tidak disimpan (fungsi layanan baru, misalnya `soPaymentStatus(so)`):
  - **Pending**: SO belum punya invoice (hanya SO, atau masih tahap surat jalan).
  - **Belum Bayar**: ada invoice dan belum ada pembayaran sama sekali.
  - **Sebagian**: ada pembayaran, tetapi masih ada sisa tagihan pada invoice mana pun.
  - **Sudah Dibayar**: ada invoice dan seluruh sisa tagihan nol.
  - SO `cancel`: tidak ada status pembayaran (tampil "-").
- Ditampilkan di daftar SO (kolom baru di sebelah Status, plus filter), di header detail SO sebagai lencana kedua, dan di keterangan pipeline. Lencana memakai kosakata warna yang sudah ada (`tone`).
- Teks penjelasan di `SoPipeline.vue` diganti: Close berarti sudah diinvoice, bukan lunas.
- Papan kerja admin tidak berubah: ia menurunkan pekerjaan dari invoice dan sisa tagihan, bukan dari status SO.
- **Data lama.** SO yang tersimpan `open` padahal sudah terkirim dan terinvoice (karena dulu belum lunas) akan benar sendiri bila status dihitung ulang. Jalankan `syncSoStatus` sekali untuk semua SO saat aplikasi dimuat (idempotent), tanpa menaikkan kunci penyimpanan.

### 4a. Revisi: Close ditentukan tombol faktur di SO (pemilik, 2026-11-11)

Menggantikan aturan Close di bagian 4. "Faktur" yang dimaksud pemilik adalah status faktur pajak, bukan invoice terbit.

- Tombol **Sudah Faktur / Belum Faktur** di kartu Informasi Order halaman detail SO. Sudah Faktur hanya bisa ditekan setelah semua barang terkirim lewat surat jalan; invoice tidak disyaratkan.
- Sudah Faktur = SO Close, Belum Faktur = SO Open. Disimpan di `so.fakturStatus`; layanan `setSoFaktur(soId, status)`.
- Satu SO bisa beberapa invoice, jadi faktur ditandai sekali di SO dan semua invoice SO itu mengikutinya, termasuk invoice yang dibuat belakangan. Tombol faktur per invoice (tabel invoice di SO dan daftar invoice) serta pilihan di form invoice dihapus.
- Buka kembali SO mengembalikan faktur SO ke Belum.
- Data lama: SO tanpa penanda diturunkan sekali dari invoicenya (sudah bila punya invoice dan semuanya sudah faktur).

### 5. Nunggak per customer (tambahan pemilik, 2026-11-11)

- Tab Nunggak di dashboard admin menampilkan satu kartu per customer: "Nunggak 3x", nomor-nomor notanya, telat terlama, dan total sisa.
- Tombol "Tagih N nota dalam 1 surat" membuka form Surat Tagihan dengan semua nota telat customer itu sudah tercentang, jadi tagihannya satu surat.
- `worklist().nunggak` (per nota) tetap ada untuk jaminan "tidak ada nota yang hilang"; `worklist().nunggakCustomer` adalah pengelompokannya.
- Notanya sendiri tidak digabung menjadi satu invoice; yang disatukan adalah surat tagihannya (pembacaan asisten atas "suratnya cuma 1x").

## Diserahkan ke pembangun

- Teks pesan kesalahan dan pemberitahuan, selama mengikuti gaya Indonesia yang ada.
- Tampilan baris surat tagihan yang `dibatalkan`.
- Memastikan `deliveryNoteValue` memakai harga SO saat ini, sehingga nilai surat jalan ikut harga baru setelah SO diubah (diperiksa dulu; bila tidak, dilaporkan).
- Menulis ulang pemeriksaan lama di `selfcheck.mjs` yang mengasumsikan "Close = lunas" (pembayaran sebagian membuat SO tetap Open, pelunasan menutup SO, menghapus pembayaran membuka kembali). Gantinya: Close terjadi saat invoice lengkap, pembayaran hanya mengubah status pembayaran.
- Pengujian di `selfcheck.mjs`: status SO dan status pembayaran untuk tiap keadaan (hanya SO, sebagian terkirim, terkirim belum diinvoice, terinvoice belum bayar, DP lunas cicilan belum, semua lunas, cancel); PPN supplier (dengan dan tanpa), pembayaran kurang ditolak dan pas diterima, pembayaran lintas cicilan hanya kelipatan utuh, undo (invoice dan pembayaran hilang, surat jalan dan stok utuh, SO kembali open dan bisa diubah, surat tagihan tetap dengan tanda dibatalkan, jadwal bisa diterbitkan ulang).

## Keputusan yang diambil asisten (mohon dikoreksi bila perlu)

- Supplier baru bawaannya tercentang "Kena PPN 11%".
- Tanpa menaikkan kunci penyimpanan; penanda kosong dibaca sebagai "kena PPN".
- Undo memakai hak `so.edit`.
- Surat tagihan yang memuat invoice terhapus dipertahankan sebagai riwayat dengan tanda dibatalkan, bukan dihapus.
- Pembayaran lintas cicilan hanya menerima kelipatan utuh dari urutan jatuh tempo.
- "Faktur" yang dimaksud pemilik pada aturan Close saya baca sebagai **invoice terbit**, bukan faktur pajak. Status faktur pajak (`fakturStatus`) tidak memengaruhi Close.
- Empat status pembayaran (dengan "Sebagian"), sesuai pilihan pemilik.
- SO yang sebagian invoicenya sudah lunas tetapi barangnya belum terkirim penuh tetap Open, dan status pembayarannya mengikuti invoice yang ada.

## Risiko

- Undo menghapus catatan pembayaran dan status faktur secara permanen dan tidak ada log audit. Konfirmasi yang merinci isinya adalah satu-satunya pengaman. Bila pemakai sering salah klik, tambahkan log penghapusan.
- Penegakan hak akses hanya di sisi klien (lihat dokumentasi teknis bagian 9), sehingga tombol undo bisa dipanggil dari konsol browser.
