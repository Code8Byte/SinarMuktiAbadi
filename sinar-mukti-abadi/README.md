# CV Sinar Mukti Abadi

Aplikasi web internal CV Sinar Mukti Abadi. Vue 3 (JavaScript), Pinia, Vue Router, Tailwind.

## Menjalankan

```bash
npm install
npm run dev     # http://localhost:5173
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

Unggah seluruh isi `dist/` (termasuk `.htaccess` untuk SPA fallback) ke `public_html` domain sinarmuktiabadi.my.id.
Gunakan FTPS dengan host `server4.hostdata.id`, karena sertifikat TLS server terdaftar atas nama itu, bukan `ftp.sinarmuktiabadi.my.id`.
Kredensial jangan disimpan di repo.

## Penyimpanan data

Belum ada backend. Data disimpan di `localStorage` browser dan diisi data contoh saat pertama dibuka.
Lapisan akses data terpusat di `src/services/`.
