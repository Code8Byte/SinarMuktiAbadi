# Website SMA & ST — Skema + Prompt Gemini/AGY

## BAGIAN 1 — Skema yang sudah dikoreksi

### 1.1 Ringkasan keputusan arsitektur

- **Satu codebase Vue, dua deployment** (SMA dan ST). Alur penjualan SMA dan ST 95% sama, jadi jangan dibuat dua project. Modul diaktifkan lewat konfigurasi `VITE_COMPANY=sma|st`.
- **Modul Pembelian + Input Barang hanya aktif di SMA.** Pembelian ST dicatat di web SMA (sesuai notes).
- **Perbedaan utama SO:**
  - SMA: baris SO wajib memilih dari master barang hasil Input Barang. Belum ada barang berarti belum bisa buat SO.
  - ST: baris SO diketik manual (deskripsi, qty, satuan, harga). Tidak ada master barang.
- **Status hutang dan piutang dihitung dari tabel pembayaran, bukan disimpan sebagai kolom bebas.** Dengan begitu DP, cicilan, dan lunas konsisten.

### 1.2 Kesalahan/ambiguitas di 4 diagram awal yang sudah dikoreksi

| Di diagram awal | Masalah | Koreksi |
|---|---|---|
| PPN / Non PPN sebagai belah ketupat dari Record Supplier | Itu atribut supplier (tipe pajak), bukan percabangan alur | Kolom `tax_type` di supplier |
| Cash / Tempo mengarah ke Recap Pembelian | Cash/Tempo adalah atribut invoice | Kolom `payment_type` di invoice |
| Input Barang setelah Record Invoice, tanpa garis ke invoice | Notes: input barang per item dan harus terhubung ke invoice supplier | Item pembelian punya FK `purchase_invoice_id` |
| Lunas / Belum Lunas / DP sebagai cabang Record Hutang | Itu status turunan, bukan langkah proses | Status dihitung dari total vs jumlah pembayaran |
| Bertahap A/B/C sebagai 3 cabang tetap | Maksudnya pengiriman parsial, jumlahnya tidak pasti tiga | Satu SO punya banyak Surat Jalan (`batch_no` 1, 2, 3, dst). **Tolong konfirmasi** |
| Sudah/Belum/Tanpa Faktur hanya ada di diagram gabungan | Tidak konsisten antar diagram | Kolom `faktur_status` di invoice penjualan, ada di keduanya |
| Surat Tagihan sebagai ujung alur | Notes: surat tagihan menampilkan invoice belum lunas beserta nominalnya | Fitur laporan: pilih customer, tampil invoice outstanding, cetak |

### 1.3 Alur final

**Pembelian (SMA saja)**
Supplier (PPN/Non PPN) → Invoice Supplier (Cash/Tempo) → Input Barang per item (pilih invoice supplier, harga manual) → Pembayaran Hutang (DP/cicil/lunas) → Rekap Pembelian, Rekap Barang, Rekap Hutang

**Penjualan (SMA dan ST)**
Customer → Sales Order (Open/Close/Cancel). Khusus SMA, barang diambil dari master barang. Khusus ST, barang diketik manual. → Surat Jalan (bisa parsial, banyak per SO) → Invoice (Sudah/Belum/Tanpa Faktur, Cash/Tempo) → Pembayaran Piutang (DP/cicil/lunas) → Rekap Penjualan, Rekap Piutang → Surat Tagihan

### 1.4 ERD (Mermaid)

```mermaid
erDiagram
  USERS {
    int id PK
    string name
    string email
    string password_hash
    string role
    bool is_active
  }

  SUPPLIERS {
    int id PK
    string name
    string address
    string phone
    enum tax_type "ppn | non_ppn"
  }
  PURCHASE_INVOICES {
    int id PK
    int supplier_id FK
    string invoice_no
    date invoice_date
    enum payment_type "cash | tempo"
    date due_date
    decimal total
  }
  ITEMS {
    int id PK
    int purchase_invoice_id FK
    string name
    string unit
    decimal qty
    decimal unit_price "input manual"
    decimal subtotal
  }
  PURCHASE_PAYMENTS {
    int id PK
    int purchase_invoice_id FK
    date paid_at
    decimal amount
    string note
  }

  CUSTOMERS {
    int id PK
    string name
    string address
    string phone
  }
  SALES_ORDERS {
    int id PK
    string so_no
    int customer_id FK
    date order_date
    enum status "open | close | cancel"
  }
  SALES_ORDER_LINES {
    int id PK
    int sales_order_id FK
    int item_id FK "nullable, hanya SMA"
    string description "wajib untuk ST"
    string unit
    decimal qty
    decimal unit_price
  }
  DELIVERY_NOTES {
    int id PK
    string sj_no
    int sales_order_id FK
    int batch_no
    date delivered_at
  }
  DELIVERY_NOTE_LINES {
    int id PK
    int delivery_note_id FK
    int sales_order_line_id FK
    decimal qty
  }
  SALES_INVOICES {
    int id PK
    string invoice_no
    int customer_id FK
    int sales_order_id FK
    enum faktur_status "sudah | belum | tanpa"
    enum payment_type "cash | tempo"
    date due_date
    decimal total
  }
  SALES_INVOICE_DELIVERIES {
    int sales_invoice_id FK
    int delivery_note_id FK
  }
  RECEIVABLE_PAYMENTS {
    int id PK
    int sales_invoice_id FK
    date paid_at
    decimal amount
    string note
  }
  BILLING_LETTERS {
    int id PK
    string letter_no
    int customer_id FK
    date issued_at
  }
  BILLING_LETTER_INVOICES {
    int billing_letter_id FK
    int sales_invoice_id FK
    decimal outstanding_snapshot
  }

  SUPPLIERS ||--o{ PURCHASE_INVOICES : "supplies"
  PURCHASE_INVOICES ||--o{ ITEMS : "contains"
  PURCHASE_INVOICES ||--o{ PURCHASE_PAYMENTS : "paid by"
  CUSTOMERS ||--o{ SALES_ORDERS : "places"
  SALES_ORDERS ||--o{ SALES_ORDER_LINES : "has"
  ITEMS ||--o{ SALES_ORDER_LINES : "dipilih (SMA)"
  SALES_ORDERS ||--o{ DELIVERY_NOTES : "dikirim bertahap"
  DELIVERY_NOTES ||--o{ DELIVERY_NOTE_LINES : "has"
  SALES_ORDER_LINES ||--o{ DELIVERY_NOTE_LINES : "terkirim"
  SALES_ORDERS ||--o{ SALES_INVOICES : "ditagih"
  DELIVERY_NOTES ||--o{ SALES_INVOICE_DELIVERIES : "masuk"
  SALES_INVOICES ||--o{ SALES_INVOICE_DELIVERIES : "mencakup"
  SALES_INVOICES ||--o{ RECEIVABLE_PAYMENTS : "dibayar"
  CUSTOMERS ||--o{ BILLING_LETTERS : "ditagih via"
  BILLING_LETTERS ||--o{ BILLING_LETTER_INVOICES : "berisi"
  SALES_INVOICES ||--o{ BILLING_LETTER_INVOICES : "tercantum"
```

Tabel `SUPPLIERS`, `PURCHASE_INVOICES`, `ITEMS`, `PURCHASE_PAYMENTS` hanya dipakai deployment SMA.

### 1.5 Aturan turunan (derived)

- `payment_status` (hutang/piutang): `sum(payments) = 0` → belum lunas; `0 < sum < total` → DP/sebagian; `sum >= total` → lunas.
- `SO.status`: Open → otomatis Close bila semua qty baris sudah terkirim lewat Surat Jalan. Cancel manual, hanya boleh bila belum ada Surat Jalan.
- Qty di Surat Jalan tidak boleh melebihi sisa qty baris SO.
- Surat Tagihan: ambil invoice milik customer dengan `payment_status != lunas`, tampilkan sisa tagihan per invoice dan total, simpan snapshot saat dicetak.

### 1.6 Role (asumsi, tolong konfirmasi)

| Role | Akses |
|---|---|
| `admin` | Semua modul + manajemen user |
| `owner` | Dashboard dan semua rekap (read-only) |
| `purchasing` | Supplier, Invoice Supplier, Input Barang, Hutang (SMA) |
| `sales` | Customer, SO, Surat Jalan, Invoice |
| `finance` | Pembayaran hutang/piutang, Surat Tagihan, semua rekap |

Role dan permission disimpan sebagai konfigurasi, bukan di-hardcode di komponen.

---

## BAGIAN 2 — PROMPT UNTUK GEMINI / AGY (copy dari sini ke bawah)

````
Kamu adalah senior frontend architect. Bangun aplikasi web internal (ERP ringan) untuk dua perusahaan, SMA (Sinar Mukti Abadi) dan ST, menggunakan Vue 3. Baca SELURUH instruksi sebelum menulis kode. Kerjakan bertahap sesuai fase di bagian akhir dan berhenti untuk konfirmasi di akhir setiap fase.

## 1. Tech stack (wajib)
- Vue 3 (Composition API, `<script setup lang="ts">`), Vite, TypeScript strict
- Vue Router 4, Pinia, Tailwind CSS
- Validasi form: VeeValidate + Zod
- Data fetching: lapisan service sendiri (axios) dengan adapter, supaya bisa memakai mock saat backend belum ada
- Test: Vitest untuk logic (composable, store, util)
- Backend belum ditentukan. Jangan membuat backend. Buat folder `docs/api-contract.md` berisi endpoint REST yang dibutuhkan frontend, lalu buat mock adapter berbasis in-memory yang mengikuti kontrak itu.

## 2. Satu codebase, dua deployment
- Satu repo, satu project Vue. Perusahaan dipilih lewat env `VITE_COMPANY=sma|st`.
- Buat `src/config/company.ts` yang meng-export flag fitur:
  - SMA: `purchasing: true`, `inventoryItems: true`, `soLineMode: 'master'`
  - ST: `purchasing: false`, `inventoryItems: false`, `soLineMode: 'manual'`
- Route modul yang tidak aktif TIDAK didaftarkan sama sekali di router (bukan disembunyikan lewat `v-if`), dan tidak ada menu-nya.
- Modul pembelian dan input barang hanya ada di SMA. Pembelian ST dicatat di web SMA.

## 3. ATURAN ARSITEKTUR (paling penting, jangan dilanggar)
Tujuan: kode mudah dikembangkan dan dirawat setahun ke depan. Jangan ambil jalan pintas.

1. **DILARANG** satu komponen dashboard/halaman yang berisi `v-if="role === ..."` untuk mengganti isi. Setiap role punya view sendiri:
   - `views/dashboard/AdminDashboardView.vue`
   - `views/dashboard/OwnerDashboardView.vue`
   - `views/dashboard/PurchasingDashboardView.vue`
   - `views/dashboard/SalesDashboardView.vue`
   - `views/dashboard/FinanceDashboardView.vue`
2. Pemilihan view per role dilakukan di **router**: route `/dashboard` di-resolve ke view sesuai role lewat navigation guard atau `redirect`, bukan lewat template.
3. Layout dipisah dari halaman: `layouts/AuthLayout.vue`, `layouts/AppLayout.vue` (sidebar, topbar, slot). Menu sidebar dibangkitkan dari satu registry (`navigation/menu.ts`) yang difilter berdasarkan role dan feature flag perusahaan, bukan ditulis berulang di template.
4. Permission berbasis **capability**, bukan nama role di komponen. Contoh: `so.create`, `so.cancel`, `invoice.create`, `payment.record`, `billing.print`. Buat `auth/permissions.ts` (peta role → capability), composable `usePermission()` dengan `can('so.cancel')`, dan directive `v-can="'so.cancel'"` untuk tombol/aksi kecil. Cek role literal (`role === 'admin'`) di komponen DILARANG.
5. Route guard: `meta: { requiresAuth, capabilities: [...] , feature?: 'purchasing' }`. Satu guard global yang membaca meta ini. Tangani redirect ke login, halaman 403, dan 404.
6. Struktur folder **feature-based**:
```
src/
  config/            company.ts, env
  auth/              store, guards, permissions, types
  navigation/        menu.ts
  layouts/
  shared/            components (DataTable, MoneyInput, StatusBadge, ConfirmDialog, FormField), composables, utils (format rupiah/tanggal)
  features/
    master/
      customers/     views, components, services, stores, types, schemas
      suppliers/     (SMA)
      items/         (SMA)
    purchasing/      (SMA) invoice-supplier, input-barang, hutang
    sales/
      orders/
      delivery-notes/
      invoices/
      receivables/
      billing-letters/
    reports/         rekap-pembelian, rekap-barang, rekap-hutang, rekap-penjualan, rekap-piutang
    users/
  router/            index.ts, modules/*.routes.ts (satu file per fitur)
  views/dashboard/   satu view per role
```
7. Komponen halaman (view) tipis: hanya merakit komponen + memanggil composable. Logic bisnis masuk ke composable/store/service dan harus bisa dites tanpa DOM.
8. Satu sumber kebenaran untuk tipe dan enum (`types/`), dipakai bersama oleh schema validasi, service, dan UI. Tidak ada string status ditulis manual di banyak tempat.
9. Tidak ada logic bisnis duplikat antara SMA dan ST. Perbedaan perilaku diselesaikan lewat flag di `company.ts` dan komponen terpisah yang jelas (misal `SoLineEditorMaster.vue` vs `SoLineEditorManual.vue`), bukan percabangan `if (company === 'sma')` tersebar.
10. Semua route modul di-lazy-load. Tidak ada `any`. Tidak ada komentar placeholder seperti "TODO implement"; kalau belum dikerjakan, nyatakan jelas di laporan fase.

## 4. Domain dan aturan bisnis

### Data
- User: name, email, role, is_active
- Supplier (SMA): name, address, phone, tax_type (`ppn` | `non_ppn`)
- Invoice Supplier (SMA): supplier, invoice_no, tanggal, payment_type (`cash` | `tempo`), due_date (wajib bila tempo), total
- Barang/Item (SMA): berasal dari Input Barang. Terhubung ke satu invoice supplier. Field: nama, satuan, qty, harga satuan (input manual), subtotal. Satu invoice supplier bisa punya banyak item (contoh supplier A: barang a, b, c, d). Saat input barang, user memilih invoice supplier asal barang.
- Pembayaran Hutang (SMA): invoice supplier, tanggal, jumlah, catatan. Boleh banyak per invoice (DP, cicilan).
- Customer: name, address, phone
- Sales Order (SO): so_no, customer, tanggal, status (`open` | `close` | `cancel`)
- Baris SO: item (nullable), deskripsi, satuan, qty, harga satuan
- Surat Jalan: sj_no, SO, batch_no (urut 1, 2, 3 per SO), tanggal, baris (baris SO + qty terkirim). Satu SO bisa punya banyak surat jalan (pengiriman bertahap).
- Invoice Penjualan: invoice_no, customer, SO, faktur_status (`sudah` | `belum` | `tanpa`), payment_type (`cash` | `tempo`), due_date, total. Satu invoice bisa mencakup satu atau lebih surat jalan.
- Pembayaran Piutang: invoice penjualan, tanggal, jumlah, catatan. Boleh banyak per invoice.
- Surat Tagihan: letter_no, customer, tanggal, daftar invoice outstanding beserta snapshot sisa tagihan.

### Aturan
- Status hutang/piutang TIDAK disimpan manual, selalu dihitung: total pembayaran = 0 → "Belum Lunas"; 0 < total pembayaran < total invoice → "DP/Sebagian"; total pembayaran ≥ total invoice → "Lunas". Buat satu util murni `computePaymentStatus()` dan tes unitnya.
- **SMA:** SO tidak bisa dibuat bila belum ada item hasil Input Barang. Baris SO dipilih dari master item (searchable select). Tampilkan empty state yang menjelaskan alasannya dan link ke halaman Input Barang.
- **ST:** tidak ada Input Barang dan tidak ada master item. Baris SO diketik manual (deskripsi, satuan, qty, harga). ST hanya memakai Customer → SO → Surat Jalan → Invoice → Piutang → Surat Tagihan.
- Qty pada Surat Jalan tidak boleh melebihi sisa qty baris SO. SO otomatis `close` saat seluruh qty terkirim. SO hanya boleh `cancel` bila belum ada Surat Jalan. SO yang `close` atau `cancel` tidak bisa diedit.
- Invoice dengan payment_type `cash` tidak punya due_date.
- Surat Tagihan: user memilih customer (atau memilih dari form invoice), sistem menampilkan HANYA invoice yang belum lunas beserta nominal sisa per invoice dan total keseluruhan (contoh: dari 100 invoice, tampilkan 50 yang belum lunas). Bisa dicetak. Snapshot sisa tagihan disimpan saat dicetak.
- Rekap (pembelian, barang, hutang, penjualan, piutang): tabel dengan filter tanggal, filter status, pencarian, total di footer, dan export CSV.

### Role dan capability (konfigurasi, mudah diubah)
- `admin`: semua capability, termasuk manajemen user
- `owner`: read-only untuk dashboard dan semua rekap
- `purchasing`: supplier, invoice supplier, input barang, hutang (hanya SMA)
- `sales`: customer, SO, surat jalan, invoice
- `finance`: pembayaran hutang/piutang, surat tagihan, semua rekap
Peta role → capability ditaruh di satu file dan mudah diedit.

## 5. UI/UX
- Bahasa antarmuka: Indonesia. Format uang Rupiah (`Rp 1.250.000`), tanggal `dd MMM yyyy`.
- Desktop-first, tetap usable di tablet. Tabel besar memakai pagination server-side di kontrak API.
- Form: validasi inline, tombol submit disabled saat loading, konfirmasi untuk aksi destruktif (cancel SO, hapus).
- Status memakai `StatusBadge` konsisten (warna + teks, bukan warna saja).
- Cetak: Surat Jalan, Invoice, dan Surat Tagihan punya halaman cetak (`@media print`) dengan header perusahaan sesuai `VITE_COMPANY`.

## 6. Fase pengerjaan (berhenti dan minta konfirmasi di akhir tiap fase)
- **Fase 0 — Rencana:** tulis `docs/architecture.md` (struktur folder, alur auth, peta permission, daftar route) dan `docs/api-contract.md`. Jangan menulis kode aplikasi dulu. Tulis juga daftar asumsi dan pertanyaan yang kamu temukan.
- **Fase 1 — Fondasi:** scaffolding project, config perusahaan, auth (login, store, guard), permission + `v-can`, `AppLayout`, menu registry, router modular, 5 dashboard view per role (isi kerangka), halaman 403/404, mock adapter, Vitest.
- **Fase 2 — Master data:** Customer; Supplier dan Item (SMA saja).
- **Fase 3 — Penjualan:** SO (dua mode editor baris), Surat Jalan bertahap, Invoice, dengan aturan bisnis di atas dan unit test.
- **Fase 4 — Piutang dan Surat Tagihan.**
- **Fase 5 — Pembelian (SMA):** Invoice Supplier, Input Barang, Hutang.
- **Fase 6 — Rekap dan dashboard** per role, export CSV.
- **Fase 7 — Cetak, polish, review akhir** terhadap aturan arsitektur pada bagian 3.

Di akhir setiap fase laporkan: file yang dibuat, aturan arsitektur yang diterapkan, hal yang sengaja belum dikerjakan, dan pertanyaan terbuka. Bila ada konflik antara kecepatan dan aturan arsitektur bagian 3, selalu pilih aturan arsitektur.
````

---

## BAGIAN 3 — Perlu dikonfirmasi ke customer

1. "Bertahap A/B/C" itu pengiriman parsial per SO (jumlahnya bebas), atau memang tahapan tetap?
2. Pembelian ST dicatat di web SMA: apakah invoice supplier tetap atas nama SMA, atau perlu penanda "untuk ST"?
3. Daftar role dan siapa boleh apa. Tabel di 1.6 hanya asumsi.
4. Apakah stok barang perlu dikurangi saat Surat Jalan (stok = masuk − keluar)? Notes belum menyebut ini.
5. "Tanpa Faktur" hanya di diagram gabungan. Apakah ST juga punya status itu?
6. Satu invoice boleh mencakup beberapa Surat Jalan, atau satu SJ satu invoice?
7. Backend memakai apa dan siapa yang mengerjakan? Prompt ini baru frontend dengan mock API.
