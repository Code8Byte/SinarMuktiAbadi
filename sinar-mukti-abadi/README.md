# CV Sinar Mukti Abadi

Aplikasi web internal CV Sinar Mukti Abadi. Vue 3 (JavaScript), Pinia, Vue Router, Tailwind.

## Menjalankan

```bash
npm install
npm run demo    # MySQL + API PHP (Laragon) + Vite sekaligus, untuk presentasi
npm run dev     # hanya Vite; MySQL dan API harus sudah jalan
npm run build   # hasil: dist/
```

## Akun demo

| Username | Kata sandi | Role |
|---|---|---|
| `admin` | `admin123` | Administrator |
| `owner` | `owner123` | Owner (read-only) |
| `sales` | `sales123` | Sales |
| `finance` | `finance123` | Finance |
| `purchasing` | `purchasing123` | Purchasing |

## Konfigurasi

Profil perusahaan (nama, alamat, NPWP) dan fitur aktif ada di `src/config/company.js`.

## Deploy

Hosting: IDCloudHost (sejak 29-11-2026; server lama `server4.hostdata.id` tidak dipakai lagi).
Unggah seluruh isi `dist/` (termasuk `.htaccess` untuk SPA fallback) dan folder `api/` ke `public_html` domain sinarmuktiabadi.my.id.
Kredensial jangan disimpan di repo.

## Penyimpanan data

Data di MySQL lewat API PHP di `api/` (lihat `api/config.example.php`). Logika bisnis tetap di browser (`src/services/`).
