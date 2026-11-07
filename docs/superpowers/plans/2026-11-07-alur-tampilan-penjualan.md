# Alur & Tampilan Penjualan — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin bisa menjawab "apa yang harus saya kerjakan sekarang?" dari satu papan, dan melihat posisi satu SO dalam alur sekali pandang, dengan tampilan berwarna yang satu warna = satu arti.

**Architecture:** Tidak ada perubahan struktur data. Logika kolom papan kerja diturunkan ke satu modul murni baru (`services/worklist.js`) yang bisa diuji tanpa DOM lewat `selfcheck.mjs`; sisanya penempatan ulang di view yang sudah ada. Pipa tahapan dihitung dari `soBilling()`/`soProgress()` yang sudah ada, bukan disimpan.

**Tech Stack:** Vue 3 (`<script setup>`), Pinia, Tailwind 3, Vite 5. Tanpa dependensi baru. Uji pakai `selfcheck.mjs` (assert Node, dijalankan `npm run check`) plus tes browser Playwright dari scratchpad.

**Spec:** `docs/superpowers/specs/2026-11-07-alur-tampilan-penjualan-design.md`

## Global Constraints

- Dua project: `sinar-mukti-abadi/` dan `sinar-tekindo/`. Setiap perubahan `src/` disalin ke keduanya; hasilnya **wajib identik kecuali `src/config/company.js`**, dibandingkan dengan `diff -r --strip-trailing-cr` (SMA CRLF, ST LF).
- `tailwind.config.js` ada di luar `src/` dan **sengaja berbeda**: SMA skala `brand` biru (yang sekarang), ST skala `brand` teal.
- Tanpa dependensi baru. Komponen rumah (`DataTable`, `AppModal`, `StatusBadge`, `PageHeader`, `StatCard`) dipakai, bukan diganti.
- Kosakata warna, berlaku di seluruh aplikasi, satu warna satu arti: `slate` = belum mulai/netral, `brand` = sedang jalan/aksi normal, `amber` = perlu perhatian/sebagian, `rose` = masalah/telat, `emerald` = selesai/lunas.
- Warna tidak boleh jadi satu-satunya penanda: setiap status wajib punya teks atau ikon.
- Tidak ada kartu angka di dashboard admin. Owner tetap dapat angka.
- Tidak ada halaman baru di menu.
- `npm run build` dan `npm run check` wajib lolos di kedua project sebelum setiap commit.

## Review Focus

Kelas input yang dampaknya besar tapi tidak otomatis teruji oleh langkah-langkah di bawah. Tiap baris sudah dititipkan tesnya ke task yang memiliki kodenya.

1. **Invoice cash belum lunas yang sudah pernah dibuatkan surat tagihan** wajib tetap muncul di Perlu Ditagih. Ini lubang yang ditemukan saat tinjauan desain; kalau hilang, keluhan "cash tidak muncul" terulang. → Task 2.
2. **SO status `cancel`** tidak boleh muncul di kolom mana pun, walau masih ada sisa qty. → Task 2.
3. **Invoice `paymentType: 'tempo'` dengan `dueDate` kosong** (data lama/rusak) tidak boleh dihitung lewat jatuh tempo — `'' < today()` bernilai true dalam perbandingan string, jadi tanpa penjagaan invoice itu salah masuk Nunggak. → Task 2.
4. **Data kosong sama sekali** (seed baru) harus menampilkan kartu "Tidak ada yang perlu dikerjakan", bukan empat kolom kosong atau error. → Task 3.
5. **SO yang sudah `close`** tidak boleh muncul di Perlu Diinvoice walau surat jalannya ada, karena semuanya sudah masuk invoice. → Task 2.

---

## File Structure

**Dibuat:**
- `src/services/worklist.js` — empat pemilih kolom papan kerja. Fungsi murni atas `db`, tanpa Vue.
- `src/features/dashboard/components/WorkCard.vue` — satu kartu papan kerja.
- `src/features/sales/components/SoPipeline.vue` — pita 5 tahap, tampilan murni.
- `src/features/sales/components/BillingLetterFormModal.vue` — buat surat tagihan dari satu invoice.

**Diubah:**
- `src/assets/main.css` — kelas komponen kosakata warna.
- `src/shared/components/StatCard.vue` — prop `tone`.
- `src/config/company.js` — hapus field mati `accent`.
- `tailwind.config.js` (ST saja) — skala `brand` jadi teal.
- `src/services/sales.js` — `setFakturStatus`, `billingLettersOfInvoice`.
- `src/features/dashboard/AdminDashboardView.vue` — jadi papan kerja.
- `src/features/dashboard/metrics.js` — buang `dueSoonInvoices` dan `unfulfilledOrders` (pindah ke `worklist.js`).
- `src/features/sales/SalesOrderDetailView.vue` — pipa tahapan, baris langkah berikutnya, query `?aksi=`.
- `src/features/sales/ReceivableListView.vue` — filter default, jumlah per filter, tombol Surat Tagihan.
- `src/features/sales/SalesInvoiceListView.vue` — tombol faktur pajak.
- `src/features/sales/BillingLetterListView.vue` — buang form pilih-customer, sisakan daftar.
- `selfcheck.mjs` — assert baru.

---

### Task 1: Kosakata warna dan identitas dua perusahaan

Fondasi yang dipakai semua task berikutnya. Tidak ada logika, jadi diverifikasi lewat build dan mata.

**Files:**
- Modify: `sinar-mukti-abadi/src/assets/main.css`
- Modify: `sinar-mukti-abadi/src/shared/components/StatCard.vue`
- Modify: `sinar-mukti-abadi/src/config/company.js` (hapus baris `accent`)
- Modify: `sinar-tekindo/tailwind.config.js`

**Interfaces:**
- Consumes: skala warna Tailwind `brand` yang sudah ada.
- Produces: kelas CSS `.tone-slate`, `.tone-brand`, `.tone-amber`, `.tone-rose`, `.tone-emerald` — masing-masing menetapkan `--tone-bg` (tint `-50`), `--tone-line` (`-200`), `--tone-text` (`-700`); `.panel-tone` (kartu dengan pita warna 3px di tepi kiri memakai `--tone-line`, latar putih); `.chip-tone` (lencana kecil memakai ketiganya). `StatCard` menerima `tone` dengan nilai `'slate' | 'brand' | 'amber' | 'rose' | 'emerald'`, default `'slate'`.

- [ ] **Step 1: Tambahkan kelas tone ke `@layer components` di `main.css`**

Lima kelas `.tone-*` yang hanya menetapkan tiga custom property, lalu `.panel-tone` dan `.chip-tone` yang membacanya. Alasan pola ini: nama kelas Tailwind harus statis supaya ikut ter-build, jadi warna dipilih dengan mengganti kelas tone di elemen induk, bukan menyusun nama kelas saat jalan.

- [ ] **Step 2: Tambahkan prop `tone` ke `StatCard.vue`**

`defineProps` dapat `tone: { type: String, default: 'slate' }`; akar komponen dapat kelas `'panel-tone tone-' + tone`. Catatan: `ReceivableListView` sudah mengirim `tone="amber"` dan `tone="rose"` hari ini dan diabaikan diam-diam — setelah langkah ini prop itu jadi berfungsi.

- [ ] **Step 3: Hapus field `accent` dari `config/company.js`**

Field mati, tidak dibaca di mana pun (`grep -rn "accent" src/` hanya menemukan deklarasinya). Dihapus supaya tidak ada dua sumber kebenaran soal warna.

- [ ] **Step 4: Ubah skala `brand` di `sinar-tekindo/tailwind.config.js` jadi teal**

Sebelas nilai `50`–`900` dari skala teal. **Jangan** pakai emerald: emerald sudah berarti "selesai/lunas", dan tabrakan itu alasan ST tidak jadi emerald.

- [ ] **Step 5: Salin perubahan `src/` ke ST dan pastikan identik**

Run: `diff -r --strip-trailing-cr sinar-mukti-abadi/src sinar-tekindo/src`
Expected: hanya `config/company.js` yang berbeda.

- [ ] **Step 6: Build kedua project**

Run: `npm run build` di kedua direktori
Expected: `✓ built`, tanpa error.

- [ ] **Step 7: Commit**

```bash
git add -A sinar-mukti-abadi/src sinar-tekindo/src sinar-tekindo/tailwind.config.js
git commit -m "feat(ui): kosakata warna satu-arti dan identitas teal untuk ST"
```

---

### Task 2: Logika kolom papan kerja

Inti yang bisa salah tanpa kelihatan. Semua butir Review Focus kecuali nomor 4 diuji di sini.

**Files:**
- Create: `sinar-mukti-abadi/src/services/worklist.js`
- Modify: `sinar-mukti-abadi/src/services/sales.js` (tambah `billingLettersOfInvoice`)
- Test: `sinar-mukti-abadi/selfcheck.mjs`

**Interfaces:**
- Consumes: dari `services/sales.js` — `lineRemaining(line)`, `uninvoicedDeliveryNotes(soId)`, `salesInvoiceRows()`, `customerOf(row)`, `soTotal(so)`, `soProgress(so)`.
- Produces: `worklist()` mengembalikan `{ dikirim, diinvoice, ditagih, nunggak }`, masing-masing array kartu. Kartu SO: `{ kind: 'so', id, soNo, customerName, nilai, sisaQty, sjSiap, percent }`. Kartu invoice: `{ kind: 'invoice', id, invoiceNo, customerName, outstanding, dueDate, paymentType, hariTelat, sudahDitagihSejak }` — `hariTelat` hanya untuk `nunggak`, `sudahDitagihSejak` jumlah hari sejak surat tagihan terakhir atau `null`. Juga `billingLettersOfInvoice(invoiceId)` di `sales.js` mengembalikan array surat tagihan yang memuat invoice itu.

- [ ] **Step 1: Tulis assert yang gagal di `selfcheck.mjs`**

Satu blok baru di akhir file. Rakit keadaan lewat fungsi service yang ada (bukan menyuntik `db` langsung), lalu assert:

```js
const W = await import('./src/services/worklist.js')
const w = () => W.worklist()

// Review Focus 1 — invoice cash belum lunas yang sudah ada surat tagihannya tetap muncul
ok(w().ditagih.some((c) => c.id === invCash.id), 'invoice cash belum lunas muncul di Perlu Ditagih')
S.createBillingLetter({ customerId: cust.id, issuedAt: '2026-01-10', invoiceIds: [invCash.id] })
ok(w().ditagih.some((c) => c.id === invCash.id), 'tetap muncul walau surat tagihan sudah dibuat')

// Review Focus 3 — tempo tanpa dueDate tidak dianggap telat
ok(!w().nunggak.some((c) => c.id === invTanpaJt.id), 'tempo tanpa jatuh tempo tidak masuk Nunggak')
ok(w().ditagih.some((c) => c.id === invTanpaJt.id), 'tempo tanpa jatuh tempo masuk Perlu Ditagih')

// tidak ada pekerjaan yang hilang — assert terpenting
const belumLunas = S.salesInvoiceRows().filter((r) => r.status !== 'lunas')
ok(belumLunas.every((r) => w().ditagih.concat(w().nunggak).some((c) => c.id === r.id)),
   'setiap invoice belum lunas muncul di Perlu Ditagih atau Nunggak')
ok(!w().ditagih.some((a) => w().nunggak.some((b) => b.id === a.id)),
   'Perlu Ditagih dan Nunggak tidak memuat invoice yang sama')

// satu SO di dua kolom pertama adalah perilaku YANG DIHARAPKAN
ok(w().dikirim.some((c) => c.id === soSebagian.id) && w().diinvoice.some((c) => c.id === soSebagian.id),
   'SO kirim-sebagian muncul di Perlu Dikirim dan Perlu Diinvoice sekaligus')

// Review Focus 2 dan 5
ok(!w().dikirim.some((c) => c.id === soCancel.id), 'SO cancel tidak muncul di papan')
ok(!w().diinvoice.some((c) => c.id === soLunas.id), 'SO yang sudah close tidak muncul di Perlu Diinvoice')
ok(!w().ditagih.concat(w().nunggak).some((c) => c.id === invLunas.id), 'invoice lunas tidak muncul di papan')
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npm run check`
Expected: FAIL — `Cannot find module` untuk `worklist.js`.

- [ ] **Step 3: Tulis `worklist()` di `src/services/worklist.js` dan `billingLettersOfInvoice(invoiceId)` di `sales.js`**

Definisi kolom, verbatim dari spec:

| Kolom | Isinya |
|---|---|
| `dikirim` | SO status `open` yang masih ada sisa qty belum terkirim |
| `diinvoice` | SO yang punya surat jalan belum masuk invoice |
| `ditagih` | invoice belum lunas yang **belum** lewat jatuh tempo |
| `nunggak` | invoice belum lunas yang **sudah** lewat jatuh tempo |

Tiga hal yang tidak ditentukan oleh tanda tangan dan wajib dipatuhi:
- SO `cancel` dibuang dari dua kolom pertama.
- Lewat jatuh tempo berarti `paymentType === 'tempo' && dueDate && dueDate < today()` — penjagaan `dueDate` wajib, karena `'' < today()` bernilai true.
- Riwayat surat tagihan **tidak menyaring apa pun**; hanya mengisi `sudahDitagihSejak`.

Urutan tiap kolom: paling mendesak di atas — `nunggak` menurun menurut `hariTelat`, `ditagih` menaik menurut `dueDate` (yang kosong paling atas), dua kolom SO menaik menurut `orderDate`.

- [ ] **Step 4: Jalankan dan pastikan lolos**

Run: `npm run check`
Expected: semua baris `ok`, nol `FAIL`.

- [ ] **Step 5: Salin ke ST dan jalankan di sana**

Run: `npm run check` di `sinar-tekindo`
Expected: semua lolos. ST non-PPN, jadi angkanya beda tapi definisi kolomnya sama.

- [ ] **Step 6: Commit**

```bash
git add -A sinar-mukti-abadi sinar-tekindo
git commit -m "feat(sales): pemilih kolom papan kerja dengan jaminan tidak ada pekerjaan hilang"
```

---

### Task 3: Papan kerja menggantikan isi dashboard admin

**Files:**
- Create: `sinar-mukti-abadi/src/features/dashboard/components/WorkCard.vue`
- Modify: `sinar-mukti-abadi/src/features/dashboard/AdminDashboardView.vue` (ganti seluruhnya)
- Modify: `sinar-mukti-abadi/src/features/dashboard/metrics.js` (hapus `dueSoonInvoices`, `unfulfilledOrders`)

**Interfaces:**
- Consumes: `worklist()` dari Task 2; `ReceivablePaymentModal` dan `BillingLetterFormModal` (Task 5) lewat `v-model` + prop `invoice`; kelas `panel-tone`/`tone-*` dari Task 1.
- Produces: `WorkCard` dengan props `{ title, subtitle, lines: String[], amount: Number, tone: String }` dan slot `actions`.

Sebelum menghapus dari `metrics.js`, pastikan `OwnerDashboardView.vue` tidak memakai keduanya — ia memakai `totalSales`, `margin`, `totalReceivable`, `totalPurchase`, `totalPayable`, `stockValue`, `openOrders`, `openOrderValue`, `overdueInvoices`, dan semuanya tetap.

- [ ] **Step 1: Tulis `WorkCard.vue`**

Kartu `panel-tone` dengan pita warna kiri, judul tebal, baris keterangan, nominal dicetak lebih besar, lalu slot `actions` di bawah.

- [ ] **Step 2: Tulis ulang `AdminDashboardView.vue` jadi empat kolom**

Tata letak: `grid gap-4 sm:grid-cols-2 xl:grid-cols-4`. Kepala kolom memakai tint tone-nya plus jumlah kartunya. Tone per kolom: `dikirim` dan `diinvoice` = `brand`, `ditagih` = `amber`, `nunggak` = `rose`.

**Urutan di layar sempit:** saat kolom bertumpuk, **Nunggak wajib paling atas**, lalu Perlu Ditagih, Perlu Dikirim, Perlu Diinvoice — yang paling mendesak dilihat lebih dulu. Urutan kiri-ke-kanan di layar lebar tetap mengikuti alur kerja (Dikirim → Diinvoice → Ditagih → Nunggak), jadi kedua urutan itu berbeda; selesaikan dengan utilitas `order-*` Tailwind pada tiap kolom, bukan dengan mengurutkan ulang arraynya.

Maksimal 6 kartu per kolom; sisanya satu tautan `+N lagi` ke `sales-orders` (dua kolom pertama) atau `receivables` (dua kolom terakhir).

Tombol: `Buat SJ` dan `Buat Nota` berpindah ke `sales-order-detail` dengan query `?aksi=sj` / `?aksi=nota` (ditangani Task 4). `Terima Bayar` dan `Surat Tagihan` membuka modalnya di halaman papan ini.

**Review Focus 4:** kalau keempat kolom kosong, render satu kartu tone `emerald` berbunyi "Tidak ada yang perlu dikerjakan" — bukan empat kolom kosong.

- [ ] **Step 3: Hapus `dueSoonInvoices` dan `unfulfilledOrders` dari `metrics.js`**

Keduanya ditambahkan untuk versi tabel dan sekarang digantikan `worklist.js`. Biarkan `overdueInvoices` — dipakai dashboard owner.

- [ ] **Step 4: Verifikasi dengan data kosong**

Jalankan dev server, masuk `admin`/`admin123` pada seed kosong.
Expected: kartu "Tidak ada yang perlu dikerjakan", nol error di console.

- [ ] **Step 5: Build dan check kedua project setelah disalin ke ST**

Run: `npm run build && npm run check` di keduanya
Expected: lolos; `diff -r --strip-trailing-cr` hanya beda `config/company.js`.

- [ ] **Step 6: Commit**

```bash
git add -A sinar-mukti-abadi sinar-tekindo
git commit -m "feat(dashboard): papan kerja empat kolom untuk admin"
```

---

### Task 4: Pipa tahapan dan langkah berikutnya di halaman SO

**Files:**
- Create: `sinar-mukti-abadi/src/features/sales/components/SoPipeline.vue`
- Modify: `sinar-mukti-abadi/src/features/sales/SalesOrderDetailView.vue`

**Interfaces:**
- Consumes: `soBilling(so)` dan `soProgress(so)` dari `sales.js` — sudah ada, tidak diubah.
- Produces: `SoPipeline` dengan satu prop `so` (Object). Tampilan murni, tanpa emit, tanpa logika pemilihan invoice.

- [ ] **Step 1: Tulis `SoPipeline.vue`**

Lima tahap: Dibuat, Dikirim, Diinvoice, Dibayar, Close. Tiap tahap punya keadaan `selesai` (tone `emerald`, ikon ✔), `jalan` (tone `brand`, ikon ◐), atau `belum` (tone `slate`, ikon ○), plus keterangan satu baris di bawahnya (tanggal, atau `2 dr 3`, atau `belum`).

Pemetaan keadaan dari data yang sudah ada — ini yang tidak ditentukan tanda tangannya:
- Dibuat: selalu `selesai`, keterangan `so.orderDate`.
- Dikirim: `selesai` kalau `soBilling(so).terkirim`, kalau tidak `jalan` bila ada yang sudah terkirim, kalau tidak `belum`.
- Diinvoice: `selesai` kalau `soBilling(so).tertagih`, `jalan` kalau `invoiceCount > 0`, kalau tidak `belum`.
- Dibayar: `selesai` kalau `soBilling(so).lunas`, `jalan` kalau `ditagih > sisa` (ada yang sudah masuk), kalau tidak `belum`.
- Close: `selesai` kalau `so.status === 'close'`, kalau tidak `belum`. SO `cancel` menampilkan satu pita tone `rose` "Dibatalkan" dan tidak menampilkan tahap.

- [ ] **Step 2: Pasang `SoPipeline` di `SalesOrderDetailView.vue` dan hapus paragraf penjelasan status**

Paragraf teks "SO baru jadi Close kalau..." digantikan pipanya. Kalimat itu dipindah jadi tooltip/`title` pada tahap Close supaya alasannya tidak hilang.

- [ ] **Step 3: Ganti tombol `1.`/`2.`/`3.` dengan baris "Langkah berikutnya"**

Hanya aksi tingkat SO yang muncul, dan hanya kalau memang mungkin: `Kirim sisa barang` bila `sisaTotal > 0`, `Invoice n SJ` bila ada surat jalan belum diinvoice. **Terima Bayar dan Surat Tagihan tidak masuk baris ini** — keduanya milik satu invoice tertentu dan tetap tinggal di barisnya di tabel Invoice.

- [ ] **Step 4: Tangani query `?aksi=sj` dan `?aksi=nota`**

Saat dipasang, kalau `route.query.aksi` bernilai `sj` buka modal surat jalan; kalau `nota` buka modal invoice. Bersihkan query sesudahnya lewat `router.replace` supaya refresh tidak membuka modal lagi.

- [ ] **Step 5: Verifikasi di browser**

Buat SO, kirim sebagian, lihat pipanya.
Expected: tahap Dikirim `jalan` dengan `1 dr 2`, Diinvoice `belum`; baris langkah berikutnya menampilkan dua tombol; membuka `/penjualan/sales-order/1?aksi=sj` langsung memunculkan modal surat jalan.

- [ ] **Step 6: Build, check, salin ke ST, commit**

```bash
git add -A sinar-mukti-abadi sinar-tekindo
git commit -m "feat(sales): pipa tahapan dan langkah berikutnya di halaman SO"
```

---

### Task 5: Piutang dan Surat Tagihan dari baris invoice

**Files:**
- Create: `sinar-mukti-abadi/src/features/sales/components/BillingLetterFormModal.vue`
- Modify: `sinar-mukti-abadi/src/features/sales/ReceivableListView.vue`
- Modify: `sinar-mukti-abadi/src/features/sales/BillingLetterListView.vue`

**Interfaces:**
- Consumes: `createBillingLetter({ customerId, issuedAt, note, invoiceIds })` dan `outstandingInvoicesOfCustomer(customerId)` dari `sales.js` — sudah ada, tidak diubah.
- Produces: `BillingLetterFormModal` dengan props `{ modelValue: Boolean, invoice: Object }`, emit `update:modelValue` dan `saved`. Mengikuti pola `ReceivablePaymentModal` yang sudah ada, termasuk mengisi ulang form setiap dibuka.

- [ ] **Step 1: Tulis `BillingLetterFormModal.vue`**

Dibuka dari satu invoice: invoice itu langsung tercentang, **dan** invoice lain customer yang sama yang belum lunas ikut terdaftar untuk dicentang — sheet SURAT TAGIHAN pada sampel memang memuat beberapa invoice dalam satu surat. Tampilkan total terpilih. Setelah simpan, arahkan ke `billing-letter-detail`.

- [ ] **Step 2: Ubah default filter `ReceivableListView` jadi `'semua'` dan beri jumlah tiap pilihan**

Ini akar rasa "cash tidak masuk": defaultnya sekarang `'belum'` sehingga baris cash/lunas hilang dari pandangan. Label jadi `Semua (12)`, `Belum Lunas (5)`, `DP / Sebagian (3)`, `Lunas (4)`, dihitung dari `computePaymentStatus` yang sudah ada (`'belum' | 'dp' | 'lunas'`) — bukan status baru.

- [ ] **Step 3: Tambahkan kolom cara bayar dan tombol Surat Tagihan per baris**

Kolom cara bayar menampilkan `Cash` atau `Tempo n hari` (selisih `invoiceDate` ke `dueDate`). Jangan mengarang istilah "DP ke-n" — DP adalah status hasil hitungan dan sudah tampil di lencana statusnya. Tombol `Surat Tagihan` di samping `Terima Bayar` yang sudah ada, nonaktif kalau `outstanding <= 0`.

- [ ] **Step 4: Buang form pilih-customer dari `BillingLetterListView`, sisakan daftar surat**

Form itu digantikan modal di Step 1. Halaman ini tinggal daftar surat tagihan yang pernah dibuat, tiap baris dengan tombol `Buka / Cetak` eksplisit.

- [ ] **Step 5: Verifikasi di browser**

Buat dua invoice untuk satu customer, satu cash satu tempo, bayar sebagian salah satunya.
Expected: halaman Piutang menampilkan ketiganya (cash, tempo, DP) tanpa mengubah filter; `Surat Tagihan` dari satu baris membuka modal dengan invoice itu tercentang dan invoice satunya terdaftar.

- [ ] **Step 6: Build, check, salin ke ST, commit**

```bash
git add -A sinar-mukti-abadi sinar-tekindo
git commit -m "feat(sales): piutang menampilkan semua cara bayar, surat tagihan per baris invoice"
```

---

### Task 6: Status faktur pajak jadi tombol

**Files:**
- Modify: `sinar-mukti-abadi/src/services/sales.js` (tambah `setFakturStatus`)
- Modify: `sinar-mukti-abadi/src/features/sales/SalesInvoiceListView.vue`
- Modify: `sinar-mukti-abadi/src/features/sales/SalesOrderDetailView.vue`
- Test: `sinar-mukti-abadi/selfcheck.mjs`

**Interfaces:**
- Produces: `setFakturStatus(invoiceId, status)` dengan `status` salah satu `'sudah' | 'belum' | 'tanpa'`; mengembalikan `{ ok, message? }`. Mutator tersendiri karena `saveSalesInvoice` menghitung ulang total dari surat jalannya, dan itu berlebihan untuk satu penanda.

- [ ] **Step 1: Tulis assert yang gagal**

`selfcheck.mjs` mengimpor `db` tapi belum mengimpor `find`, jadi ambil barisnya lewat `db` supaya tidak perlu menambah impor:

```js
const baris = () => db.salesInvoices.find((r) => r.id === inv.row.id)
const sebelumTotal = baris().total
ok(S.setFakturStatus(inv.row.id, 'sudah').ok, 'faktur ditandai sudah')
ok(baris().fakturStatus === 'sudah', 'status faktur tersimpan')
ok(baris().total === sebelumTotal, 'total invoice tidak berubah saat menandai faktur')
ok(!S.setFakturStatus(inv.row.id, 'ngawur').ok, 'status faktur di luar daftar ditolak')
```

- [ ] **Step 2: Jalankan dan pastikan gagal**

Run: `npm run check`
Expected: FAIL — `S.setFakturStatus is not a function`.

- [ ] **Step 3: Tulis `setFakturStatus` di `sales.js`**

Tolak status di luar `features.fakturStatuses` milik perusahaan itu. Jangan menyentuh `dpp`, `ppn`, atau `total`.

- [ ] **Step 4: Jalankan dan pastikan lolos**

Run: `npm run check`
Expected: empat baris `ok` baru.

- [ ] **Step 5: Pasang tombolnya**

Di `SalesInvoiceListView` dan di tabel Invoice pada `SalesOrderDetailView`, hanya bila `features.ppn`: lencana statusnya jadi tombol yang membalik `sudah`/`belum` sekali klik. Hak akses `invoice.edit`. Tetap bisa diklik walau invoicenya lunas — penerbitan faktur pajak jalannya sendiri. **Tidak** dipasang di Piutang: halaman itu soal uang, bukan pajak.

- [ ] **Step 6: Build, check, salin ke ST, commit**

```bash
git add -A sinar-mukti-abadi sinar-tekindo
git commit -m "feat(sales): tandai faktur pajak sekali klik dari baris invoice"
```

---

### Task 7: Verifikasi menyeluruh dan deploy

**Files:**
- Test: skrip Playwright di direktori scratchpad (bukan di dalam project)

- [ ] **Step 1: Pastikan kedua `src/` identik**

Run: `diff -r --strip-trailing-cr sinar-mukti-abadi/src sinar-tekindo/src`
Expected: hanya `config/company.js`.

- [ ] **Step 2: Build dan check kedua project**

Run: `npm run build && npm run check` di keduanya
Expected: `✓ built` dan nol `FAIL`.

- [ ] **Step 3: Tes browser alur utuh di kedua dev server**

Satu skrip menjalankan: login admin → papan kerja terisi → `Buat SJ` dari kartu masuk ke halaman SO dengan modal terbuka → kirim bertahap → `Buat Nota` → Piutang menampilkan cash+tempo+DP tanpa ubah filter → `Surat Tagihan` dari baris → `Terima Bayar` → SO jadi Close.
Expected: semua lolos, nol error JS, dan papan kerja kosong di akhir karena semuanya sudah beres.

- [ ] **Step 4: Minta persetujuan sebelum deploy**

Deploy menimpa situs yang dipakai pemilik. Tunjukkan hasil verifikasi dulu, jangan deploy tanpa diminta.

- [ ] **Step 5: Deploy kedua situs**

Upload seluruh `dist` lewat curl FTPS ke `public_html`, lalu hapus file `assets/` lama yang tidak ada di build baru. Urutan upload-dulu-lalu-buang: tidak ada jeda situs mati. Verifikasi hash `index-*.js` live sama dengan lokal dan deep link membalas 200.

- [ ] **Step 6: Commit terakhir**

```bash
git add -A docs sinar-mukti-abadi sinar-tekindo
git commit -m "chore: verifikasi alur dan tampilan penjualan di kedua situs"
```
