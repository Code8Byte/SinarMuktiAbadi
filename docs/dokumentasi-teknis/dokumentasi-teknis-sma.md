# Dokumentasi Teknis: Aplikasi Penjualan dan Pembelian CV Sinar Mukti Abadi

Untuk: tim IT customer. Isi: arsitektur, peta kode, kode yang terhubung ke data, aturan bisnis, cara menjalankan dan merilis, serta panduan memindahkan penyimpanan dari browser ke server database.

Dokumen ini ditulis dari kode sumber (folder `sinar-mukti-abadi`). Setiap nama berkas, fungsi, dan koleksi di sini ada di kode. Bagian yang berupa usulan ditandai **Usulan**.

## 1. Ringkasan

| Hal | Keterangan |
|---|---|
| Jenis aplikasi | Aplikasi web satu halaman (SPA) yang berjalan penuh di browser |
| Teknologi | Vue 3, Pinia, Vue Router 4, Tailwind CSS 3, build dengan Vite 5 |
| Bahasa | JavaScript (bukan TypeScript) |
| Penyimpanan data | **Belum ada server.** Seluruh data disimpan sebagai satu string JSON di `localStorage` browser |
| Modul | Penjualan (SO, Surat Jalan, Invoice, Piutang, Surat Tagihan), Pembelian (Invoice Supplier, Hutang, Input Barang), Master data, Laporan, Dashboard |
| Pengguna | Dua level: Administrator dan Owner (hanya melihat) |
| Pemeriksaan otomatis | `npm run check` menjalankan `selfcheck.mjs` (99 pemeriksaan, semuanya lulus saat dokumen ini ditulis) |

Akibat penting dari penyimpanan di browser: setiap komputer atau browser punya salinan data sendiri, dan data tidak dibagi antar pengguna. Sebelum dipakai bersama oleh beberapa orang, aplikasi ini perlu backend (bagian 8).

## 2. Arsitektur

Alur data satu arah, dari tampilan sampai penyimpanan:

```
Tampilan (features/*.vue)
        |  memanggil fungsi
        v
Layanan (services/sales.js, purchasing.js, worklist.js, numbering.js)
        |  membaca/menulis lewat insert, update, remove, find
        v
Penyimpanan (services/db.js): objek reaktif Vue bernama db
        |  watch(db, deep) menyimpan otomatis setiap ada perubahan
        v
localStorage["erp.sma.v5"]  (satu string JSON)
```

Dua hal yang membedakannya dari aplikasi yang memakai server:

- **Semua akses data sinkron.** Tidak ada `await`, tidak ada `fetch`. Fungsi layanan langsung mengembalikan hasil. Ini menentukan seberapa besar pekerjaan migrasi (bagian 8).
- **Sebagian tampilan membaca `db` langsung**, tidak lewat layanan (daftar lengkap di bagian 6.3).

## 3. Menjalankan, membangun, menguji

Prasyarat: Node.js (dikembangkan dengan Node 24) dan npm.

| Perintah | Fungsi |
|---|---|
| `npm install` | Memasang dependensi |
| `npm run dev` | Server pengembangan di `http://localhost:5173` |
| `npm run build` | Membangun ke folder `dist/` |
| `npm run preview` | Menjalankan hasil build secara lokal |
| `npm run check` | Menjalankan `selfcheck.mjs` (uji alur penjualan dan data contoh) |

Alias `@` menunjuk ke folder `src` (`vite.config.js`). Untuk uji di Node, `register-hook.mjs` dan `alias-hook.mjs` meniru alias itu dan menambah ekstensi `.js`. `selfcheck.mjs` memalsukan `localStorage` sebelum memuat `db.js`, sehingga uji berjalan tanpa browser.

## 4. Struktur folder

| Lokasi | Tanggung jawab |
|---|---|
| `src/main.js`, `src/App.vue` | Titik masuk aplikasi |
| `src/router/index.js` | Daftar rute, pembatasan berdasarkan hak akses dan fitur, judul halaman |
| `src/navigation/menu.js` | Susunan menu samping dan syarat tampilnya |
| `src/auth/authStore.js` | Login, logout, pengguna aktif (Pinia) |
| `src/auth/permissions.js` | Daftar peran dan kemampuan (capability) |
| `src/config/company.js` | Profil perusahaan, rekening bank, penanda fitur (`features`) |
| `src/services/db.js` | Penyimpanan data (bagian 5) |
| `src/services/seed.js` | Data contoh awal (`buildSeed`) |
| `src/services/sales.js` | Seluruh logika penjualan (35 fungsi) |
| `src/services/purchasing.js` | Logika pembelian, supplier, barang (16 fungsi) |
| `src/services/worklist.js` | Papan kerja admin: daftar pekerjaan yang perlu dikerjakan |
| `src/services/numbering.js` | Format nomor dokumen |
| `src/features/sales/` | Halaman penjualan (10 halaman, 6 komponen) |
| `src/features/purchasing/` | Halaman pembelian |
| `src/features/master/` | Customer, Supplier, Barang, Pengguna |
| `src/features/reports/` | Rekap Penjualan, Piutang, Pembelian, Hutang, Barang |
| `src/features/dashboard/` | Dashboard Admin (papan kerja) dan Owner, `metrics.js` |
| `src/shared/components/` | Komponen umum: modal, tabel, header cetak, badge status, toast |
| `src/shared/utils/` | Format rupiah dan tanggal, hitung pembayaran, ekspor CSV, kecilkan gambar, warna status |
| `src/shared/composables/` | `usePermission` (dan direktif `v-can`), `useToast` |
| `public/` | `.htaccess` (pengalihan SPA) dan `logo.png` |

## 5. Lapisan data (`src/services/db.js`)

### 5.1 Koleksi

`db` adalah objek reaktif dengan 12 koleksi. Sebelas berupa larik baris, satu (`counters`) berupa objek.

`users`, `customers`, `suppliers`, `purchaseInvoices`, `items`, `purchasePayments`, `salesOrders`, `deliveryNotes`, `salesInvoices`, `receivablePayments`, `billingLetters`, `counters`.

### 5.2 Fungsi akses

| Fungsi | Perilaku |
|---|---|
| `find(koleksi, id)` | Mengembalikan satu baris atau `null` |
| `insert(koleksi, data)` | Memberi `id` (maksimum id + 1) dan `createdAt` (ISO), lalu menambah baris |
| `update(koleksi, id, patch)` | Menggabungkan `patch` ke baris yang ada |
| `remove(koleksi, id)` | Menghapus baris |
| `nextId(koleksi)` | Id berikutnya, dihitung di sisi klien |
| `nextCounter(prefix, tahun)` | Nomor urut per tahun, disimpan di `db.counters["SO-2026"]` |

### 5.3 Penyimpanan otomatis

- Kunci: `erp.<company.code>.v5`, yaitu `erp.sma.v5`.
- Saat dimuat: bila ada isi di `localStorage`, dipakai; bila tidak, `buildSeed()` mengisi data contoh.
- `watch(db, ..., { deep: true })` menulis ulang seluruh JSON setiap ada perubahan apa pun.
- Bila penulisan gagal (kuota penuh), muncul satu pesan kesalahan sekali saja: "Penyimpanan browser penuh, perubahan TIDAK tersimpan."

### 5.4 Hal yang harus diwaspadai

- **Menaikkan nomor versi kunci (`v5` menjadi `v6`) membuang semua data yang sudah ada di browser pemakai.** Itu dilakukan setiap bentuk data contoh berubah. Jangan lakukan pada data sungguhan tanpa jalur migrasi.
- Seluruh database berada dalam satu string. Kuota `localStorage` sekitar 5 MB. Bukti transfer berupa gambar disimpan sebagai teks di dalamnya, karena itu `shared/utils/image.js` memperkecil gambar (sisi terpanjang 1200 piksel, batas sekitar 400 KB per bukti).
- Id dihitung di klien dan tidak aman bila dua orang menulis bersamaan.
- Tidak ada transaksi. Fungsi seperti `createDeliveryNote` mengubah beberapa koleksi berurutan (baris SO, stok barang, surat jalan); bila terhenti di tengah, data bisa tidak sinkron.
- Status SO (`open`, `close`, `cancel`) disimpan di baris SO tetapi dihitung ulang oleh `syncSoStatus` setiap ada kirim, invoice, atau pembayaran.

## 6. Kode yang terhubung ke data

Ini bagian paling penting untuk migrasi. Kode terbagi menjadi empat tingkat menurut cara menyentuh data.

### 6.1 Tingkat 1: inti penyimpanan

| Berkas | Peran |
|---|---|
| `services/db.js` | Satu-satunya yang menyentuh `localStorage` untuk data bisnis |
| `services/seed.js` | Membuat data contoh; ikut berubah bila skema berubah |

### 6.2 Tingkat 2: layanan (sudah terpusat)

Semua aturan bisnis ada di sini. Tampilan seharusnya hanya memanggil fungsi-fungsi ini.

**`services/sales.js`**

| Kelompok | Fungsi |
|---|---|
| Customer | `customerOf`, `saveCustomer`, `deleteCustomer` |
| Sales Order | `saveSalesOrder`, `cancelSalesOrder`, `soTotal`, `lineRemaining`, `soProgress`, `canCreateSo`, `soBilling`, `syncSoStatus` |
| Kesepakatan bayar | `soTerms`, `soPakaiJadwal`, `terbitkanJadwalTagihan`, konstanta `PAYMENT_TERMS` |
| Surat Jalan | `deliveryNotesOfSo`, `createDeliveryNote`, `deleteDeliveryNote`, `deliveryNoteValue`, `uninvoicedDeliveryNotes` |
| Invoice | `saveSalesInvoice`, `deleteSalesInvoice`, `setFakturStatus`, `salesInvoicesOfSo`, `salesInvoiceSummary`, `salesInvoiceRows` |
| Piutang dan pembayaran | `receivablePaymentsOf`, `recordReceivablePayment`, `recordPaymentAcrossSo`, `deleteReceivablePayment`, `outstandingInvoicesOfCustomer` |
| Surat Tagihan | `createBillingLetter`, `billingLettersOfInvoice`, `deleteBillingLetter` |
| Laporan | `marginSummary` |

**`services/purchasing.js`**: `supplierOf`, `paymentsOf`, `itemsOf`, `invoiceSummary`, `purchaseInvoiceRows`, `saveSupplier`, `deleteSupplier`, `computeTotals`, `savePurchaseInvoice`, `deletePurchaseInvoice`, `saveItem`, `deleteItem`, `recordPurchasePayment`, `deletePurchasePayment`, `itemStock`.

**`services/worklist.js`**: `worklist()` menyusun empat kolom papan kerja admin (Perlu Dikirim, Perlu Diinvoice, Perlu Ditagih, Nunggak).

**`services/numbering.js`**: `docNumber`, `padNumber`, `tahapLabel`, `shortNumber`.

### 6.3 Tingkat 3: tampilan yang membaca `db` langsung

Berkas-berkas ini melewati layanan dan mengakses `db.<koleksi>` sendiri. Saat pindah ke server, **inilah yang harus diubah terlebih dahulu**, karena data tidak lagi tersedia sebagai larik di memori.

| Berkas | Yang dibaca langsung |
|---|---|
| `features/dashboard/metrics.js` | `salesOrders`, `customers`, `suppliers`, `items`, `deliveryNotes` (hitungan dan nilai untuk dashboard) |
| `features/master/CustomerListView.vue` | `customers` (baris 30) |
| `features/master/SupplierListView.vue` | `suppliers` (baris 29) |
| `features/master/ItemListView.vue` | `items`, `suppliers` |
| `features/master/UserListView.vue` | `users`, termasuk pemeriksaan username kembar |
| `features/purchasing/ItemEntryView.vue` | `suppliers`, `purchaseInvoices` |
| `features/purchasing/PurchaseInvoiceListView.vue` | `suppliers` |
| `features/reports/ItemReportView.vue` | `items`, `suppliers` |
| `features/reports/PayableReportView.vue` | `suppliers` (pilihan filter) |
| `features/reports/ReceivableReportView.vue` | `customers` (pilihan filter) |
| `features/reports/SalesReportView.vue` | `customers` (pilihan filter) |
| `features/sales/SalesOrderListView.vue` | `salesOrders` |
| `features/sales/SalesOrderFormView.vue` | `customers`, `items` |
| `features/sales/DeliveryNoteListView.vue` | `deliveryNotes`, `salesInvoices` |
| `features/sales/BillingLetterListView.vue` | `billingLetters` |
| `features/sales/SalesInvoiceListView.vue` | `salesOrders` |
| `features/sales/components/SalesInvoiceFormModal.vue` | `salesOrders` |
| `features/sales/components/SoLineEditorMaster.vue` | `items` |

Enam berkas lain mengimpor `db` tetapi tidak memakainya (impor yang tersisa, aman dihapus saat migrasi): `features/sales/SalesOrderDetailView.vue`, `SalesInvoiceDetailView.vue`, `DeliveryNoteDetailView.vue`, `BillingLetterDetailView.vue`, `features/purchasing/PurchaseInvoiceDetailView.vue`, dan `features/dashboard/AdminDashboardView.vue`. Halaman-halaman ini tetap memanggil layanan secara sinkron, jadi ikut terdampak oleh perubahan ke asinkron.

### 6.4 Tingkat 4: autentikasi

`auth/authStore.js` membaca `db.users` untuk login dan menyimpan id pengguna aktif di `localStorage["erp.sma.session"]`. Detail di bagian 9.

### 6.5 Berkas yang tidak menyentuh data

`shared/components/*`, `shared/utils/format.js`, `payment.js`, `csv.js`, `tone.js`, `router/index.js` (hanya membaca `authStore`), `navigation/menu.js`, `config/company.js` aman dari perubahan penyimpanan.

## 7. Aturan bisnis dan lokasinya di kode

| Aturan | Lokasi | Rincian |
|---|---|---|
| Format nomor dokumen | `numbering.js: docNumber` | `nomor` + huruf tahap + `/JENIS/SMA/bulan romawi/tahun 2 digit`, misalnya `471/NS/SMA/XI/26` |
| Jenis nomor | `sales.js` | SJ (surat jalan), NS (invoice), INV-SP (surat tagihan) |
| Nomor SO | `sales.js: saveSalesOrder` | Urut per tahun lewat `nextCounter('SO')`, disimpan di `soSeq` |
| SJ dan invoice memakai nomor SO | `sales.js` | Ditambah huruf tahap A, B, C lewat `tahapLabel` |
| Nomor Surat Tagihan | `sales.js: createBillingLetter` | Mengikuti urutan kode customer (SMA-007 menjadi 007) |
| PPN | `purchasing.js: computeTotals` | 11% (`PPN_RATE`), dibulatkan, bila `features.ppn` aktif |
| Kesepakatan bayar | `sales.js: PAYMENT_TERMS` | `full`, `tempo`, `dp` |
| SO memakai jadwal | `sales.js: soPakaiJadwal` | Bila `dp`, atau `tempo` dengan cicilan lebih dari satu |
| Jadwal tagihan | `sales.js: terbitkanJadwalTagihan` | Sekali klik; nilai dibagi pada nilai sebelum pajak, PPN ditambah per invoice; selisih pembulatan masuk angsuran pertama |
| SO berjadwal tidak menagih dari surat jalan | `sales.js: uninvoicedDeliveryNotes`, `saveSalesInvoice` | Invoice dari surat jalan ditolak pada SO berjadwal |
| SO Close | `sales.js: soBilling`, `syncSoStatus` | Terkirim penuh, semua surat jalan tertagih (atau jadwal sudah terbit), dan sisa tagihan nol |
| Pembayaran melebihi sisa | `sales.js: recordReceivablePayment` | Ditolak |
| Satu pembayaran lintas cicilan | `sales.js: recordPaymentAcrossSo` | Dialokasikan ke jatuh tempo terdekat dulu; melebihi total sisa ditolak |
| Surat Tagihan kembar | `sales.js: createBillingLetter` | Customer, tanggal, dan himpunan invoice sama ditolak; mengembalikan surat yang sudah ada |
| Edit SO | `sales.js: saveSalesOrder` | Tidak bisa bila sudah close, cancel, atau sudah ada invoice; qty tidak boleh di bawah yang sudah terkirim |
| Papan kerja | `worklist.js` | Invoice belum lunas selalu masuk Perlu Ditagih atau Nunggak; Nunggak hanya invoice tempo yang lewat jatuh tempo |
| Stok barang | `purchasing.js: itemStock` | `qty - qtyOut`; `qtyOut` naik tiap surat jalan |

## 8. Panduan pindah ke backend

Ini panduan **Usulan**, bukan fitur yang sudah ada.

### 8.1 Mengapa lapisan layanan memudahkan

Aturan bisnis sudah terkumpul di `services/`. Pindah ke server berarti menggantikan cara layanan itu membaca dan menulis data, tanpa menulis ulang halaman dari nol. Tantangan utamanya satu: **semua akses data kini sinkron dan harus menjadi asinkron.**

### 8.2 Langkah yang disarankan

1. **Rancang skema SQL** dari 12 koleksi (kerangka di 8.4). Baris yang tertanam (`salesOrders.lines`, `deliveryNotes.lines`, `billingLetters.invoices`) menjadi tabel anak. Larik `salesInvoices.deliveryNoteIds` menjadi tabel penghubung.
2. **Bangun API** (misalnya REST). Pemetaan fungsi ke endpoint ada di 8.3.
3. **Tulis lapisan repositori asinkron** (misalnya `services/api.js`) yang menggantikan `find/insert/update/remove`.
4. **Ubah layanan menjadi asinkron** (`async/await`). Aturan bisnis yang menulis banyak koleksi sekaligus sebaiknya pindah ke server dalam satu transaksi (daftar di 8.5).
5. **Ubah 18 berkas tingkat 3** di bagian 6.3: ganti `db.<koleksi>` dengan pemuatan data lewat layanan atau penyimpanan Pinia.
6. **Pindahkan autentikasi ke server** (bagian 9).
7. **Pindahkan bukti transfer ke penyimpanan berkas.** Simpan jalur berkasnya di kolom `bukti`, bukan teks gambar.
8. **Pindahkan penomoran ke server.** `nextId` dan `nextCounter` harus dijamin unik oleh basis data, bukan dihitung di klien.
9. **Sesuaikan `selfcheck.mjs`.** Sekarang ia memalsukan `localStorage`; uji perlu diarahkan ke API uji atau layanan dengan basis data uji.
10. **Sediakan jalur impor.** Tulis skrip yang membaca JSON dari `erp.sma.v5` dan memasukkannya ke basis data, bila ada data nyata di browser pemakai.

### 8.3 Pemetaan fungsi ke endpoint (Usulan)

| Fungsi sekarang | Endpoint usulan |
|---|---|
| `saveCustomer`, `deleteCustomer` | `POST/PUT/DELETE /customers` |
| `saveSalesOrder`, `cancelSalesOrder` | `POST/PUT /sales-orders`, `POST /sales-orders/{id}/cancel` |
| `terbitkanJadwalTagihan` | `POST /sales-orders/{id}/schedule` |
| `createDeliveryNote`, `deleteDeliveryNote` | `POST /delivery-notes`, `DELETE /delivery-notes/{id}` |
| `saveSalesInvoice`, `deleteSalesInvoice` | `POST/PUT/DELETE /sales-invoices` |
| `setFakturStatus` | `PATCH /sales-invoices/{id}/faktur` |
| `recordReceivablePayment`, `deleteReceivablePayment` | `POST/DELETE /receivable-payments` |
| `recordPaymentAcrossSo` | `POST /sales-orders/{id}/payments` |
| `createBillingLetter`, `deleteBillingLetter` | `POST/DELETE /billing-letters` |
| `salesInvoiceRows`, `worklist`, `marginSummary` | `GET` yang dihitung server (daftar dengan sisa tagihan, papan kerja, rekap) |
| `saveSupplier`, `saveItem`, `savePurchaseInvoice`, `recordPurchasePayment` | CRUD pada `/suppliers`, `/items`, `/purchase-invoices`, `/purchase-payments` |
| `login`, `logout` | `POST /auth/login`, `POST /auth/logout` |

### 8.4 Kerangka skema SQL (Usulan, gaya MySQL)

```sql
CREATE TABLE customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) UNIQUE, name VARCHAR(150), address TEXT,
  pic VARCHAR(100), phone VARCHAR(50), npwp VARCHAR(40)
);
CREATE TABLE sales_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  so_no VARCHAR(10), so_seq INT, status ENUM('open','close','cancel'),
  customer_id INT NOT NULL, order_date DATE, po_no VARCHAR(50), note TEXT,
  payment_term ENUM('full','tempo','dp'), tempo_days INT, dp_amount DECIMAL(15,0), cicilan_count INT,
  FOREIGN KEY (customer_id) REFERENCES customers(id)
);
CREATE TABLE sales_order_lines (
  id INT AUTO_INCREMENT PRIMARY KEY, sales_order_id INT NOT NULL, item_id INT NULL,
  description VARCHAR(255), unit VARCHAR(20), qty DECIMAL(15,2),
  unit_price DECIMAL(15,0), unit_cost DECIMAL(15,0), qty_delivered DECIMAL(15,2) DEFAULT 0,
  FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id)
);
CREATE TABLE delivery_notes (
  id INT AUTO_INCREMENT PRIMARY KEY, sj_no VARCHAR(40), sales_order_id INT NOT NULL,
  batch_no INT, delivered_at DATE, vehicle VARCHAR(50), note TEXT,
  FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id)
);
CREATE TABLE delivery_note_lines (
  delivery_note_id INT NOT NULL, sales_order_line_id INT NOT NULL, qty DECIMAL(15,2),
  PRIMARY KEY (delivery_note_id, sales_order_line_id)
);
CREATE TABLE sales_invoices (
  id INT AUTO_INCREMENT PRIMARY KEY, invoice_no VARCHAR(40), sales_order_id INT NOT NULL,
  customer_id INT NOT NULL, invoice_date DATE, due_date DATE NULL,
  payment_type ENUM('cash','tempo'), schedule_kind VARCHAR(20), schedule_label VARCHAR(150),
  faktur_status VARCHAR(10), faktur_no VARCHAR(40),
  ppn_enabled TINYINT(1), dpp DECIMAL(15,0), ppn DECIMAL(15,0), total DECIMAL(15,0), note TEXT
);
CREATE TABLE sales_invoice_delivery_notes (
  sales_invoice_id INT NOT NULL, delivery_note_id INT NOT NULL,
  PRIMARY KEY (sales_invoice_id, delivery_note_id)
);
CREATE TABLE receivable_payments (
  id INT AUTO_INCREMENT PRIMARY KEY, sales_invoice_id INT NOT NULL,
  paid_at DATE, amount DECIMAL(15,0), method VARCHAR(30), bukti_path VARCHAR(255), note TEXT
);
CREATE TABLE billing_letters (
  id INT AUTO_INCREMENT PRIMARY KEY, letter_no VARCHAR(40), customer_id INT NOT NULL,
  issued_at DATE, total DECIMAL(15,0), note TEXT
);
CREATE TABLE billing_letter_invoices (
  billing_letter_id INT NOT NULL, sales_invoice_id INT NOT NULL,
  invoice_no VARCHAR(40), invoice_date DATE, due_date DATE NULL,
  total DECIMAL(15,0), outstanding_snapshot DECIMAL(15,0),
  PRIMARY KEY (billing_letter_id, sales_invoice_id)
);
```

Tabel pembelian (`suppliers`, `purchase_invoices`, `items`, `purchase_payments`), `users`, dan tabel penghitung nomor mengikuti pola yang sama; lihat kamus data di Lampiran A.

### 8.5 Operasi yang harus berjalan dalam satu transaksi

| Fungsi | Mengubah |
|---|---|
| `createDeliveryNote` | Surat jalan, `qtyDelivered` di baris SO, `qtyOut` di barang, status SO |
| `deleteDeliveryNote` | Kebalikan dari di atas |
| `terbitkanJadwalTagihan` | Beberapa invoice sekaligus, status SO, nomor invoice |
| `recordPaymentAcrossSo` | Beberapa baris pembayaran, status SO |
| `saveSalesOrder` (baru) | Baris SO dan penghitung nomor `SO-<tahun>` |
| `createBillingLetter` | Surat dan baris isinya, serta pemeriksaan duplikat |

## 9. Autentikasi dan otorisasi

### 9.1 Cara kerja sekarang

- Login: `authStore.login` mencari pengguna di `db.users` berdasarkan username atau email (huruf besar kecil tidak dibedakan), lalu membandingkan **kata sandi teks biasa** dengan `user.password`.
- Sesi: id pengguna disimpan di `localStorage["erp.sma.session"]`. Tidak ada token dan tidak ada masa berlaku.
- Pengguna nonaktif (`isActive: false`) ditolak.

### 9.2 Hak akses

Didefinisikan di `auth/permissions.js`. Ada dua peran: `admin` (Administrator, memiliki semua kemampuan) dan `owner` (hanya `report.view`, `so.view`, `invoice.view`).

Kemampuan yang ada: `user.manage`, `customer.manage`, `supplier.manage`, `item.manage`, `purchase.invoice.manage`, `purchase.payment.record`, `so.view`, `so.create`, `so.edit`, `so.cancel`, `sj.manage`, `invoice.view`, `invoice.create`, `invoice.edit`, `receivable.record`, `billing.manage`, `report.view`.

Penegakannya ada di tiga tempat, **semuanya di sisi klien**:

| Tempat | Mekanisme |
|---|---|
| Rute | `router/index.js: beforeEach` memeriksa `meta.capabilities` dan `meta.feature`, mengalihkan ke halaman 403 |
| Menu | `navigation/menu.js` menyembunyikan menu yang tidak diizinkan |
| Tombol | Direktif `v-can` (`shared/composables/usePermission.js`) menghapus elemen dari tampilan |

### 9.3 Yang harus diperbaiki sebelum dipakai sungguhan

- **Kata sandi disimpan teks biasa** di data dan di data contoh. Gunakan hash di server (bcrypt atau argon2).
- **Pembatasan Owner hanya kosmetik.** Karena semua data ada di browser, siapa pun dapat membuka konsol browser dan mengubahnya. Hak akses harus diperiksa lagi di server pada setiap permintaan.
- **Akun demo** (`admin / admin123`, `owner / owner123`) ada di data contoh dan README. Hapus atau ganti sebelum dipakai.
- Tambahkan token sesi dengan masa berlaku, pembatasan percobaan login, dan pencatatan aktivitas.

## 10. Konfigurasi dan penanda fitur

Berkas `src/config/company.js`:

| Pengaturan | Fungsi |
|---|---|
| `code` (`sma`) | Bagian dari kunci penyimpanan (`erp.sma.v5`) |
| `shortName` (`SMA`) | Dipakai di nomor dokumen |
| `name`, `title`, `city`, `signer`, `bank` | Profil dan rekening yang tercetak pada dokumen |
| `address`, `phone`, `npwp` | Saat ini masih kosong atau `-`; isi sebelum dokumen resmi dicetak |
| `features.purchasing` | Menampilkan modul pembelian |
| `features.inventoryItems` | Memakai master barang pada SO |
| `features.soLineMode` | Mode baris SO (`master`) |
| `features.ppn` | Menghitung PPN pada invoice |
| `features.fakturStatuses` | Status faktur pajak: `sudah`, `belum` |

## 11. Pengujian

`selfcheck.mjs` menguji alur penjualan dan data contoh: nomor surat jalan bertahap, aturan status Close, kesepakatan DP dan tempo, pembayaran lintas cicilan, penolakan surat tagihan kembar, dan kesehatan data contoh. Saat dokumen ini ditulis, seluruh 99 pemeriksaan lulus. Uji ini tidak mencakup tampilan; pemeriksaan tampilan dilakukan manual di browser.

## 12. Perilaku yang perlu diketahui

- `today()` (di `shared/utils/format.js`) memakai UTC, sedangkan pemakai berada di WIB (UTC+7). Antara pukul 00:00 dan 07:00 WIB, invoice yang jatuh tempo hari itu baru berpindah ke Nunggak terlambat sampai tujuh jam. Perbaiki saat pindah ke server dengan menetapkan zona waktu bisnis.
- Invoice tempo tanpa tanggal jatuh tempo diberi label "Cash" di Piutang. Itu tidak bisa dibuat lewat form (form menolaknya), hanya pada data lama atau rusak.
- Cetak dokumen memakai fitur cetak browser. Halaman detail surat jalan, invoice, dan surat tagihan mencetak otomatis bila dibuka dengan `?cetak=1`.

## 13. Hosting dan rilis

| Hal | Keterangan |
|---|---|
| Domain | `sinarmuktiabadi.my.id` |
| Isi yang diunggah | Seluruh isi `dist/` ke `public_html` |
| Pengalihan SPA | `public/.htaccess` (otomatis ikut ke `dist/`) mengalihkan semua alamat yang bukan berkas ke `index.html` memakai `mod_rewrite` Apache |
| Cara unggah | FTPS. Pakai host `server4.hostdata.id`, karena sertifikat TLS server terdaftar atas nama itu, bukan `ftp.sinarmuktiabadi.my.id` |
| Kredensial | Tidak disimpan di repositori |
| Setelah build | Berkas di `dist/assets` bernama berdasarkan hash isi. Hapus berkas lama yang sudah tidak dirujuk agar folder tidak menumpuk |

Langkah rilis ringkas: `npm run check`, lalu `npm run build`, unggah isi `dist/`, hapus aset lama di server, buka situs dan periksa satu halaman dalam (misalnya `/penjualan/sales-order`) agar yakin pengalihan SPA bekerja.

## 14. Risiko dan batasan yang sudah diketahui

| Risiko | Dampak | Penanganan |
|---|---|---|
| Data hanya di browser | Data hilang bila data browser dihapus; tidak ada berbagi antar pengguna | Backend dan basis data (bagian 8), backup |
| Kuota `localStorage` sekitar 5 MB | Penyimpanan gagal bila penuh (pengguna diberi peringatan) | Pindahkan bukti ke berkas di server |
| Kata sandi teks biasa dan hak akses di klien | Siapa pun dapat melihat atau mengubah data dan hak akses | Autentikasi dan otorisasi di server (bagian 9.3) |
| Naik versi kunci penyimpanan | Menghapus data pemakai | Jalur migrasi sebelum mengubah bentuk data |
| Tanpa transaksi | Data bisa tidak sinkron bila proses terhenti | Transaksi basis data (bagian 8.5) |
| `today()` memakai UTC | Selisih hingga tujuh jam pada status Nunggak | Tetapkan zona waktu bisnis |

## Lampiran A. Kamus data

Tipe: teks, angka, tanggal (`YYYY-MM-DD`), waktu (ISO), logika (benar/salah). `FK` = merujuk ke koleksi lain.

### customers
| Kolom | Tipe | Keterangan |
|---|---|---|
| id | angka | Kunci utama |
| code | teks | `SMA-001`, `SMA-002`, dan seterusnya |
| name, address, pic, phone, npwp | teks | Profil customer |

### suppliers
| Kolom | Tipe | Keterangan |
|---|---|---|
| id | angka | Kunci utama |
| code | teks | `SUP-001` dan seterusnya |
| (profil) | teks | Mengikuti isian form supplier |

### items (barang)
| Kolom | Tipe | Keterangan |
|---|---|---|
| id | angka | Kunci utama |
| code | teks | `BRG-001` dan seterusnya |
| name, unit | teks | Nama dan satuan |
| purchaseInvoiceId | FK | Invoice pembelian asal barang |
| qty | angka | Jumlah masuk |
| unitPrice | angka | Harga satuan beli |
| subtotal | angka | `qty x unitPrice` |
| qtyOut | angka | Jumlah keluar; naik tiap surat jalan; stok = `qty - qtyOut` |

### purchaseInvoices
| Kolom | Tipe | Keterangan |
|---|---|---|
| id, invoiceNo | angka, teks | Kunci dan nomor invoice supplier |
| supplierId | FK | suppliers |
| invoiceDate, dueDate | tanggal | `dueDate` kosong bila tunai |
| paymentType | teks | `cash` atau `tempo` |
| ppnEnabled, dpp, ppn, total | logika, angka | Pajak dan total |
| note | teks | Catatan |

### purchasePayments
| Kolom | Tipe | Keterangan |
|---|---|---|
| id | angka | Kunci utama |
| purchaseInvoiceId | FK | purchaseInvoices |
| (tanggal, jumlah, cara bayar, catatan) | | Mengikuti form pembayaran hutang |

### salesOrders
| Kolom | Tipe | Keterangan |
|---|---|---|
| id, soNo, soSeq | angka, teks, angka | `soNo` berformat tiga digit |
| status | teks | `open`, `close`, `cancel` |
| customerId | FK | customers |
| orderDate | tanggal | Tanggal order |
| poNo, note | teks | Nomor PO customer dan catatan |
| paymentTerm | teks | `full`, `tempo`, `dp` |
| tempoDays | angka | Jatuh tempo dalam hari |
| dpAmount | angka | Nominal DP (bila `dp`) |
| cicilanCount | angka | Jumlah cicilan |
| lines | larik | Baris barang, lihat berikut |

### salesOrders.lines (tertanam)
| Kolom | Tipe | Keterangan |
|---|---|---|
| id | angka | Unik di dalam satu SO |
| itemId | FK | items; boleh kosong |
| description, unit | teks | Deskripsi dan satuan |
| qty, unitPrice, unitCost | angka | Jumlah, harga jual, harga pokok |
| qtyDelivered | angka | Jumlah yang sudah dikirim |

### deliveryNotes
| Kolom | Tipe | Keterangan |
|---|---|---|
| id, sjNo | angka, teks | Nomor memakai nomor SO dan huruf tahap |
| salesOrderId | FK | salesOrders |
| batchNo | angka | Tahap kirim 1, 2, 3 (tampil A, B, C) |
| deliveredAt | tanggal | Tanggal kirim |
| vehicle, note | teks | Kendaraan dan catatan |
| lines | larik | `{ salesOrderLineId, qty }` |

### salesInvoices
| Kolom | Tipe | Keterangan |
|---|---|---|
| id, invoiceNo | angka, teks | Nomor `NS` memakai nomor SO |
| salesOrderId, customerId | FK | salesOrders, customers |
| invoiceDate, dueDate | tanggal | `dueDate` kosong bila tunai |
| paymentType | teks | `cash` atau `tempo` |
| deliveryNoteIds | larik FK | Surat jalan yang ditagih; kosong pada invoice jadwal |
| scheduleKind, scheduleLabel | teks | `dp` atau `cicilan`, dan keterangannya (bila dari jadwal) |
| fakturStatus, fakturNo | teks | Status dan nomor faktur pajak (`sudah`, `belum`, atau `tanpa`) |
| ppnEnabled, dpp, ppn, total | logika, angka | Pajak dan total |
| note | teks | Catatan |

### receivablePayments
| Kolom | Tipe | Keterangan |
|---|---|---|
| id | angka | Kunci utama |
| salesInvoiceId | FK | salesInvoices |
| paidAt | tanggal | Tanggal bayar |
| amount | angka | Nominal |
| method | teks | Misalnya `transfer` |
| note | teks | Catatan (misalnya "DP") |
| bukti | teks | Gambar bukti transfer yang sudah dikecilkan, berbentuk data URL |

### billingLetters
| Kolom | Tipe | Keterangan |
|---|---|---|
| id, letterNo | angka, teks | Nomor `INV-SP` mengikuti urutan customer |
| customerId | FK | customers |
| issuedAt | tanggal | Tanggal surat |
| note, total | teks, angka | Catatan; total = jumlah sisa tagihan saat dicetak |
| invoices | larik | `{ salesInvoiceId, invoiceNo, invoiceDate, dueDate, total, outstandingSnapshot }` |

### users
| Kolom | Tipe | Keterangan |
|---|---|---|
| id, name, email, username | angka, teks | Identitas |
| password | teks | **Teks biasa saat ini** (lihat bagian 9.3) |
| role | teks | `admin` atau `owner` |
| isActive | logika | Akun aktif atau tidak |

### counters
Objek, bukan larik. Kunci `SO-<tahun>` berisi nomor SO terakhir pada tahun itu, misalnya `{ "SO-2026": 12 }`.

## Lampiran B. Berkas pendukung

Folder `docs/alur-penjualan/` berisi diagram alur dan ERD (`.figcraft` dan `.png`) serta deck presentasi (`.deckcraft` dan `.pdf`).
