# Desain: Alur & Tampilan Penjualan (SMA / ST)

Tanggal: 2026-11-07
Status: disetujui pemilik 2026-11-07 (opsi "Setuju, lanjut" — termasuk ST teal)

## Maksud dan alasannya

Pemilik sudah bisa menjalankan alur penjualan, tapi tersesat di tengahnya. Kata-katanya
sendiri: *"habis ke surat jalan aku mulai bingung"*. Yang hilang bukan tombolnya — tombolnya
ada — tapi **apa langkah berikutnya**. Dia harus mengingat urutannya, dan aplikasinya tidak
membantu.

Tambahan keluhan yang konkret:

- Rekap Piutang terasa tidak memuat customer cash, padahal seharusnya cash, tempo, dan DP
  semuanya masuk.
- Surat Tagihan harus bisa ditekan dari baris customer yang bersangkutan, bukan dari halaman
  terpisah yang mengharuskan memilih customer lagi.
- Kalau sudah bayar, "tinggal diisikan formnya" — di tempat itu juga.
- Tampilannya terlalu polos. Boleh berwarna. **Yang penting tidak membuat bingung.**

Pengguna sebenarnya: dua orang (admin dan owner), bukan orang teknis. Kalau alurnya perlu
ditebak, tidak akan dipakai.

## Yang sudah dipastikan: model datanya benar

Diklarifikasi 2026-11-07. Urutannya **invoice dulu, bayar belakangan**:

```
SO 001
 └─ SJ 001A, 001B, 001C          (kirim sekaligus atau bertahap)
     └─ NOTA 001/NS/SMA/I/26     <- tagihan terbit di sini
         ├─ bayar DP   05 Jan
         ├─ bayar DP   20 Jan
         └─ pelunasan  03 Feb -> LUNAS
             └─ SO 001 jadi CLOSE
```

Cocok dengan sampel: `SAMPLE NOTA.xls` bertanggal 04 Januari, sheet PEMBAYARAN di
`SAMPLE RECAP PENJUALAN.xlsx` bertanggal 05 Januari.

**Konsekuensinya: tidak ada perubahan struktur data sama sekali.** `services/sales.js`,
`soBilling`, `syncSoStatus`, penomoran dokumen, semuanya tetap. Pekerjaan ini murni penempatan
dan tampilan. Itu yang membuat ruang lingkupnya sempit.

## Sasaran

1. Dari layar mana pun, admin bisa menjawab "apa yang harus saya kerjakan sekarang?" tanpa
   membuka menu lain.
2. Di satu SO, posisinya dalam alur terlihat sekali pandang, beserta satu tombol langkah
   berikutnya.
3. Rekap Piutang memuat cash, tempo, dan DP sekaligus secara default.
4. Surat Tagihan dan Terima Bayar bisa dilakukan dari baris invoicenya.
5. Tampilan berwarna dan punya karakter, dengan satu kosakata warna yang konsisten.

## Bukan sasaran

- Mengubah struktur data, penomoran dokumen, atau aturan status Close.
- Mengubah tata letak dokumen cetak (Surat Jalan, Nota) — itu sudah cocok dengan sampel Excel.
- Alur pembelian. `REV Diagram Pembelian.pdf` belum ditinjau; dikerjakan terpisah.
- Mode gelap, animasi, grafik.
- Backend/database. Aplikasinya tetap statis dengan localStorage per browser.

## Anti-sasaran

Hal-hal yang membuat pekerjaan ini **gagal walau secara teknis jalan**:

- **Warna jadi dekorasi.** Kalau satu warna berarti dua hal berbeda di dua layar, itu lebih
  buruk daripada polos. Satu warna = satu arti, di seluruh aplikasi.
- **Pekerjaan hilang dari papan.** Kalau ada SO atau invoice yang masih butuh ditindak tapi
  tidak muncul di kolom mana pun, papannya berbohong dan itu lebih buruk daripada tidak ada
  papan. Ini anti-sasaran yang paling penting.
- **Satu pekerjaan tampil dua kali.** Yang harus saling eksklusif adalah **pekerjaannya**,
  bukan ordernya. Satu SO boleh muncul di Perlu Dikirim *dan* Perlu Diinvoice sekaligus, karena
  "kirim sisanya" dan "invoice SJ yang sudah siap" memang dua pekerjaan berbeda yang dua-duanya
  benar — itu justru inti bisnisnya (kirim bertahap, invoice jalan terus). Yang dilarang adalah
  satu pekerjaan yang sama tampil di dua kolom.
- **Menambah layar.** Keluhan aslinya adalah terlalu banyak pindah menu. Solusi yang menambah
  halaman baru memperburuknya.
- **Angka di dashboard admin.** Sudah diputuskan di meeting sebelumnya: admin dapat daftar
  yang bisa dikerjakan, bukan kartu angka. Owner yang dapat angka.

## Batasan

- Vue 3 + Tailwind, tanpa dependensi baru. Komponen rumah (`DataTable`, `AppModal`,
  `StatusBadge`, `PageHeader`, `StatCard`) dipakai apa adanya, bukan diganti.
- Dua project, kode identik kecuali `src/config/company.js`. Setiap perubahan harus disalin ke
  keduanya dan hasilnya wajib identik selain file config itu.
- Harus lolos `npm run build` dan `npm run check` di kedua project.
- Deploy via FTPS ke shared hosting; tetap aplikasi statis.
- SMA PPN selalu 11%, ST selalu non-PPN. Sudah diputuskan, tidak dibuka lagi.

## Pendekatan yang dipertimbangkan

**A. Pusatnya di halaman SO.** Pipa tahapan di halaman detail SO plus tombol langkah
berikutnya. Menu lain jadi daftar saja.
*Untung:* paling sedikit kerja, memperbaiki keterbacaan di dalam satu order.
*Rugi:* admin masih harus mencari sendiri SO mana yang perlu disentuh hari ini — tidak
menyelesaikan "apa langkah berikutnya" di tingkat hari kerja.

**B. Papan kerja antrean.** Halaman depan jadi papan kolom: Perlu Dikirim / Perlu Diinvoice /
Perlu Ditagih / Nunggak. Tombol aksi menempel di kartunya.
*Untung:* admin tidak mencari, dia dikasih tahu. Dashboard admin yang sekarang sudah separuh ke
arah ini, jadi ini memperkuat yang ada, bukan bikin baru.
*Rugi:* paling banyak kerja baru; butuh definisi kolom yang rapi supaya tidak ada pekerjaan
yang terlewat.

**C. Wizard terkunci 1–5.** Langkah berurutan, yang berikut mati sampai yang sebelumnya selesai.
*Dibuang.* Bertabrakan dengan inti bisnisnya: kirim bertahap dan DP berkali-kali tidak linier,
dan koreksi kesalahan jadi sulit.

**Dipilih pemilik: B di atas A** (keduanya, papan kerja sebagai lapisan utama). Alasannya
keluhan aslinya adalah soal tidak tahu langkah berikutnya, dan itu masalah tingkat hari kerja,
bukan tingkat satu order. A sendirian tidak menyelesaikannya; B sendirian membuat satu order
sulit dilihat utuh.

## Yang dibangun

### 1. Papan kerja — menggantikan isi dashboard admin

Bukan halaman baru: `AdminDashboardView.vue` yang sekarang (tiga tabel) **berubah bentuk** jadi
papan empat kolom. Owner tetap `OwnerDashboardView.vue` dengan angkanya.

```
Apa yang perlu dikerjakan                                  Senin, 7 Nov 2026

PERLU DIKIRIM 2      PERLU DIINVOICE 3    PERLU DITAGIH 1     NUNGGAK 2
 biru                 biru                 amber               rose
┌──────────────┐    ┌──────────────┐     ┌──────────────┐    ┌──────────────┐
│ SO 004       │    │ SO 001       │     │ NOTA 002     │    │ NOTA 003     │
│ Unggul Jaya  │    │ Unggul Jaya  │     │ Berkah Cipta │    │ Anugrah Enzi │
│ sisa 3 baris │    │ 2 SJ siap    │     │ tempo 30 hr  │    │ telat 12 hari│
│ Rp 1.260.000 │    │ Rp 1.398.600 │     │ Rp 1.500.000 │    │ Rp 890.000   │
│ [Buat SJ]    │    │ [Buat Nota]  │     │ [Surat Tagih]│    │ [Terima Byr] │
└──────────────┘    └──────────────┘     └──────────────┘    └──────────────┘
```

Dua kolom pertama bicara soal **SO**, dua kolom terakhir soal **invoice**. Definisinya:

| Kolom | Isinya |
|---|---|
| Perlu Dikirim | SO status `open` yang masih ada sisa qty belum terkirim |
| Perlu Diinvoice | SO yang punya surat jalan belum masuk invoice (`uninvoicedDeliveryNotes`) |
| Perlu Ditagih | invoice belum lunas yang **belum** lewat jatuh tempo |
| Nunggak | invoice belum lunas yang **sudah** lewat jatuh tempo |

**Keputusan saya (revisi setelah tinjauan): SO boleh muncul di dua kolom pertama sekaligus.**
Kasus "sudah kirim sebagian, SJ-nya siap diinvoice, sisanya masih mau dikirim" adalah kasus
normal di bisnis ini, bukan kasus pinggir. Kalau salah satu kolom "menang", pekerjaan yang lain
hilang dari papan — tepat anti-sasaran yang paling penting. Dua kartunya menampilkan tombol
berbeda (`Buat SJ` vs `Buat Nota`), jadi tidak ada ambiguitas: itu dua pekerjaan, bukan satu
pekerjaan yang tampil dua kali.

**Keputusan saya (revisi setelah tinjauan): syarat "belum pernah dibuatkan surat tagihan"
dibuang dari Perlu Ditagih.** Versi pertama saya punya lubang: invoice cash yang belum lunas
tidak punya `dueDate` sehingga tidak pernah "lewat jatuh tempo", jadi begitu surat tagihannya
dibuat sekali, invoice itu **hilang dari papan selamanya** — padahal uangnya belum masuk. Itu
akan mengulang persis keluhan "cash tidak muncul". Jadi: riwayat surat tagihan tidak menyaring
apa pun, hanya jadi keterangan di kartunya ("sudah ditagih 3 hari lalu"), supaya admin tahu
tagihan itu sudah pernah dikirim tanpa kartunya menghilang.

Dengan begitu invoice belum lunas **selalu** ada di salah satu dari dua kolom terakhir. Invoice
cash yang belum lunas masuk Perlu Ditagih — memang perlu ditagih sekarang.

**Batas jumlah kartu:** maksimal 6 kartu per kolom, diurutkan paling mendesak di atas, sisanya
jadi tautan `+18 lagi` ke daftar lengkapnya (Sales Order untuk dua kolom pertama, Piutang untuk
dua kolom terakhir). Papan ini untuk "apa yang saya kerjakan sekarang", daftar lengkapnya sudah
punya halaman sendiri — jadi tiga tabel yang sekarang tidak perlu dipertahankan di bawah papan.

Kalau semua kolom kosong, papan diganti satu kartu tenang: "Tidak ada yang perlu dikerjakan."

**Perilaku tombol** — dipilih begini supaya tidak melompat kalau tidak perlu:

- `Buat SJ` dan `Buat Nota` butuh konteks satu SO utuh → pindah ke halaman SO itu dan modalnya
  langsung terbuka (lewat query, mis. `?aksi=sj`).
- `Terima Bayar` dan `Surat Tagihan` berdiri sendiri → modalnya terbuka di papan itu juga.

### 2. Pipa tahapan di halaman SO

Ditambahkan di atas `SalesOrderDetailView.vue`, menggantikan paragraf penjelasan status yang
sekarang berupa teks.

```
SO 001  ·  PT Unggul Jaya Abadi                            [ BELUM LUNAS ]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 ①Dibuat ──▶ ②Dikirim ──▶ ③Diinvoice ──▶ ④Dibayar ──▶ ⑤Close
  ✔ 2 Jan     ◐ 2 dr 3      ○ belum        ○ —          ○ —
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 Langkah berikutnya:  [ Kirim sisa barang ]   [ Invoice 2 SJ ]
```

Semua datanya sudah tersedia dari `soBilling()` dan `soProgress()` yang ada — tidak ada
perhitungan baru. Tahap dihitung, bukan disimpan.

Baris "Langkah berikutnya" menggantikan tombol `1.` `2.` `3.` yang sekarang: hanya aksi yang
memang mungkin saat itu yang ditampilkan, jadi admin tidak perlu menebak mana yang aktif.

**Keputusan saya: baris ini hanya memuat aksi tingkat SO** — `Kirim sisa barang` dan
`Invoice n SJ`. Terima Bayar dan Surat Tagihan **tidak** masuk ke sini, karena keduanya milik
satu invoice tertentu dan satu SO bertahap biasa punya 2–3 invoice dengan status berbeda; tombol
di baris ini tidak bisa menjawab "invoice yang mana". Keduanya tetap tinggal di tabel Invoice di
bawahnya, di barisnya masing-masing, di mana identitas invoicenya jelas. Efek sampingnya bagus:
pita tahapan jadi komponen tampilan murni tanpa logika pemilihan invoice.

### 3. Halaman Piutang

- Filter default **"semua"**, bukan "belum lunas" — ini akar rasa "cash tidak masuk".
- Pilihan filternya diberi jumlah: `Semua (12)`, `Belum Lunas (5)`, `DP / Sebagian (3)`,
  `Lunas (4)`. Jumlahnya dihitung dari `computePaymentStatus` yang sudah ada, bukan status baru.
- Tiap baris dapat tombol **Surat Tagihan** di samping **Terima Bayar** yang sudah ada.
- Kolom cara bayar menunjukkan `Cash` atau `Tempo 30 hari`.

**Koreksi setelah tinjauan:** versi pertama saya menulis kolom "DP ke-*n*". Itu salah — datanya
tidak punya konsep DP sama sekali, hanya `paymentType: cash | tempo` ditambah catatan
pembayaran. "DP" adalah *status* hasil hitungan (`computePaymentStatus` mengembalikan `dp` kalau
sudah dibayar sebagian), bukan jenis pembayaran. Jadi tidak ada yang perlu diturunkan baru:
kolom cara bayar bilang Cash/Tempo, dan lencana status yang sudah ada bilang `DP / Sebagian`.
Ketiga hal yang kamu sebut tetap terlihat di satu daftar, tanpa mengarang istilah baru.

### 4. Surat Tagihan dari baris invoice

Modal baru `BillingLetterFormModal.vue`, dipakai dari halaman Piutang, papan kerja, dan halaman
SO. Dibuka dari satu invoice, invoice itu langsung tercentang, **dan** invoice lain customer
yang sama yang belum lunas ikut terdaftar untuk dicentang — sampel sheet SURAT TAGIHAN memang
memuat beberapa invoice dalam satu surat.

Halaman Surat Tagihan yang sekarang tetap ada sebagai daftar surat yang pernah dibuat; form
pilih-customer-dulu di halaman itu dibuang karena sudah digantikan modal ini.

### 5. Status faktur pajak jadi aksi

Keputusan saya: "sudah faktur / belum faktur" adalah **faktur pajak PPN**, hal terpisah dari
Nota. Nota tetap terbit walau faktur pajaknya belum dibuat. Hanya relevan di SMA
(`features.ppn`).

Sekarang statusnya hanya label. Diubah jadi tombol kecil di baris invoice: sekali klik
menandai sudah/belum, tanpa membuka form Ubah Invoice.

**Keputusan saya:** butuh mutator kecil sendiri (`setFakturStatus`), karena `saveSalesInvoice`
menghitung ulang total dari surat jalannya dan itu berlebihan untuk mengubah satu penanda.
Tombolnya muncul di **halaman Invoice dan tabel Invoice di halaman SO saja**, tidak di Piutang —
Piutang soal uang, bukan soal pajak. Tetap bisa diklik walau invoicenya sudah lunas, karena
penerbitan faktur pajak jalannya sendiri, tidak terikat pembayaran. Hak aksesnya `invoice.edit`.

### 6. Kosakata warna

Ini keputusan saya — pemilik menyerahkan tampilan ("berwarna sesukamu"), dengan syarat tidak
membingungkan. Karena itu aturannya: **satu warna, satu arti, di seluruh aplikasi.**

| Warna | Artinya | Dipakai di |
|---|---|---|
| slate | belum mulai / netral | tahap belum tercapai, baris nonaktif |
| brand (biru) | sedang jalan, aksi normal | tahap berjalan, kolom Perlu Dikirim & Perlu Diinvoice |
| amber | perlu perhatian, sebagian | DP/sebagian, kolom Perlu Ditagih, sisa belum kirim |
| rose | masalah | telat bayar, kolom Nunggak, SO dibatalkan |
| emerald | selesai | lunas, SO Close, tahap tercapai |

Yang membuatnya tidak polos tanpa jadi ramai: pita warna tipis di tepi kiri kartu, latar
bertint lembut (`-50`) untuk kepala kolom, kepala halaman dengan pita gradien tipis warna
perusahaan, dan angka penting dicetak lebih besar. Badan tabel tetap putih supaya tetap mudah
dibaca.

**Warna perusahaan dibedakan — tapi bukan emerald.** Sekarang kedua aplikasi sama-sama biru dan
`company.accent` ada di config tanpa dipakai sama sekali.

**Koreksi setelah tinjauan:** rencana awal saya memberi ST warna emerald. Itu bertabrakan
langsung dengan aturan saya sendiri — emerald berarti "selesai/lunas", jadi di ST tombol aktif,
tautan, dan tahap "sedang jalan" akan hijau semua, sewarna dengan lencana "Lunas". Tepat jenis
kebingungan yang kamu minta dihindari. **ST jadi teal**, yang jelas beda dari emerald, dan arti
emerald tetap "selesai" di kedua aplikasi tanpa kecuali.

**Cara memasangnya:** warnanya di-remap pada skala `brand` di `tailwind.config.js` masing-masing
project — SMA biru, ST teal. Bukan dibaca dari `company.accent` saat jalan, karena nama kelas
Tailwind harus berupa teks statis supaya ikut ter-build. `tailwind.config.js` ada di luar `src/`,
jadi aturan "kedua `src/` identik" tetap terpenuhi. Field `company.accent` yang mati itu dihapus
supaya tidak ada dua sumber kebenaran soal warna.

Warna tidak boleh jadi satu-satunya penanda: tiap status tetap ada teks atau ikonnya, supaya
tetap terbaca saat dicetak hitam-putih dan oleh orang yang sulit membedakan warna.

## Yang diserahkan ke pelaksana

- Nilai spasi, radius, dan ukuran huruf yang tepat; cukup ikut gaya `main.css` yang ada.
- Apakah pita tahapan jadi komponen sendiri atau menempel di `SalesOrderDetailView` — silakan
  pilih yang lebih sedikit kodenya, asal dipakai di satu tempat saja.
- Bentuk ikon tahap (✔ / ◐ / ○ atau SVG).
- Tata letak papan kerja di layar sempit: kolom jadi bertumpuk; urutan tumpukan ikut prioritas
  (Nunggak paling atas).
- Tambahan assert di `selfcheck.mjs` untuk definisi kolom papan kerja — lihat Verifikasi.

## Verifikasi

- `npm run build` dan `npm run check` lolos di kedua project.
- Assert baru yang paling penting — **tidak ada pekerjaan yang hilang**: setiap invoice yang
  belum lunas wajib muncul di Perlu Ditagih atau Nunggak (tidak boleh nol kolom), termasuk
  invoice cash yang sudah pernah dibuatkan surat tagihan. Dan setiap SO `open` yang masih punya
  sisa kirim wajib muncul di Perlu Dikirim.
- Assert pendamping: Perlu Ditagih dan Nunggak tidak pernah memuat invoice yang sama; satu SO
  boleh ada di Perlu Dikirim dan Perlu Diinvoice sekaligus (ini diuji sebagai perilaku yang
  **diharapkan**, bukan dilarang).
- Tes browser pada kedua situs: papan kerja terisi dari data nyata, tombolnya membuka aksi yang
  benar, Piutang menampilkan cash + tempo + DP sekaligus, Surat Tagihan jadi dari baris invoice,
  nol error JS.
- Kedua `src/` identik kecuali `config/company.js`, **dibandingkan dengan line ending
  dinormalkan** (`diff --strip-trailing-cr`) — SMA pakai CRLF, ST pakai LF, jadi perbandingan
  mentah selalu gagal walau isinya sama.
