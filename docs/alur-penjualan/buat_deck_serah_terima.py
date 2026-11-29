# Deck presentasi serah terima Penjualan SMA untuk DeckCraft.
#   python buat_deck_serah_terima.py
#   deckcraft-cli run --cmd-file tmp/deck.txt --save deck-penjualan-sma.deckcraft
import json, os

AQ = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(AQ, 'tmp')
os.makedirs(D, exist_ok=True)
ALUR = os.path.join(AQ, 'alur-penjualan-sma.png')
ERD = os.path.join(AQ, 'erd-penjualan-sma.png')

L = []


def c(cmd, **p):
    L.append(cmd + '=' + json.dumps(p, ensure_ascii=False) if p else cmd)


def tabel(rows, rect, ukuran=13, lebar=None):
    c('insert.table', rows=len(rows), cols=len(rows[0]), rect=rect)
    for r, baris in enumerate(rows):
        for k, isi in enumerate(baris):
            c('text.set', text=isi, cell=[r, k])
    c('format.size', size=ukuran)
    c('table.options', bandedRows=False)
    c('table.cellFill', color='#F4EFE3')
    c('table.cellFill', color='#B8531C', cells=[[0, k] for k in range(len(rows[0]))])
    for k, w in enumerate(lebar or []):
        c('table.columnWidth', col=k, width=w)


def slide(judul, isi=None):
    c('slide.new', layout='titleAndContent' if isi else 'titleOnly', title=judul, **({'body': isi} if isi else {}))


c('file.new')
c('file.properties', title='Sistem Penjualan CV Sinar Mukti Abadi', company='CV Sinar Mukti Abadi')
c('slide.new', layout='title', title='Sistem Penjualan',
  body='CV Sinar Mukti Abadi, dari Sales Order sampai Surat Tagihan dan rekap')

# 2. Gambaran
slide('Gambaran sistem', '\n'.join([
    'Satu pintu Penjualan: Sales Order, Surat Jalan, Invoice, Piutang, Surat Tagihan',
    'Tagihan mengikuti kesepakatan bayar yang dicatat di Sales Order',
    'Rekap Penjualan dan Rekap Piutang selalu dihitung dari data yang sama',
    'Dua level pengguna: Administrator (input) dan Owner (hanya melihat)',
    'Berjalan di browser, tanpa instalasi di komputer pemakai',
]))

# 3. Alur
slide('Alur penjualan')
c('insert.smartArt', kind='process', items=['Sales Order', 'Surat Jalan atau Jadwal', 'Invoice', 'Piutang dan Bayar', 'Surat Tagihan', 'Rekap'])
c('insert.textBox', rect=[60, 440, 840, 60],
  text='Full dan Tempo satu kali: tagihan lahir dari Surat Jalan. DP atau Tempo bercicilan: tagihan lahir dari jadwal. Diagram lengkap ada di lampiran.')
c('format.size', size=16)

# 4. Kesepakatan bayar
slide('Cara bayar disepakati di Sales Order')
tabel([
    ['Kesepakatan', 'Yang diisi di SO', 'Tagihan lahir dari'],
    ['Full Payment', 'Tidak ada tambahan', 'Surat Jalan, lalu Invoice'],
    ['Tempo', 'Jatuh tempo (hari), jumlah cicilan', '1 kali: Surat Jalan. Lebih dari 1 kali: jadwal tagihan'],
    ['DP + Cicilan', 'Nominal DP, jumlah cicilan, jatuh tempo', 'Jadwal tagihan, satu klik: DP dan tiap cicilan jadi invoice'],
], [60, 130, 840, 260], 14, [170, 270, 400])

# 5. Penomoran dan aturan
slide('Penomoran dan aturan bisnis', '\n'.join([
    'Format nomor: 471/NS/SMA/XI/26 (nomor, jenis, SMA, bulan romawi, tahun)',
    'Surat Jalan dan Invoice memakai nomor SO; tahap kirim jadi huruf (A, B, ...)',
    'Surat Tagihan memakai nomor urut customer, kode INV-SP',
    'PPN 11% dihitung per invoice; cicilan dibagi dari nilai sebelum pajak',
    'SO Close hanya bila barang terkirim penuh, semua tertagih, dan lunas',
    'Satu transfer bisa melunasi beberapa cicilan, mulai dari jatuh tempo terdekat',
    'Surat Tagihan kembar (customer, tanggal, invoice sama) ditolak',
]))

# 6. Hak akses
slide('Akun dan hak akses')
tabel([
    ['Kemampuan', 'Administrator', 'Owner'],
    ['Melihat SO, invoice, dan semua rekap', 'Ya', 'Ya'],
    ['Membuat dan mengubah SO, Surat Jalan, Invoice', 'Ya', 'Tidak'],
    ['Mencatat pembayaran dan membuat Surat Tagihan', 'Ya', 'Tidak'],
    ['Mengelola customer, supplier, dan barang', 'Ya', 'Tidak'],
    ['Pembelian dan hutang', 'Ya', 'Tidak'],
    ['Mengelola pengguna', 'Ya', 'Tidak'],
], [60, 125, 840, 300], 14, [440, 200, 200])

# 7. Database
slide('Struktur database: tabel penjualan')
tabel([
    ['Tabel', 'Isi', 'Terhubung ke'],
    ['customers', 'Data customer', 'salesOrders'],
    ['salesOrders', 'Kesepakatan bayar, status open/close/cancel', 'customers, barisnya, surat jalan, invoice'],
    ['deliveryNotes', 'Surat Jalan per tahap kirim', 'salesOrders'],
    ['salesInvoices', 'Invoice, PPN, status faktur pajak', 'salesOrders, surat jalan (N:M)'],
    ['receivablePayments', 'Pembayaran dan bukti transfer', 'salesInvoices'],
    ['billingLetters', 'Surat Tagihan', 'customers, salesInvoices'],
    ['items', 'Barang dan stok keluar', 'baris SO'],
], [60, 125, 840, 360], 13, [200, 330, 310])

# 8. Tabel pendukung
slide('Tabel pendukung')
tabel([
    ['Tabel', 'Isi'],
    ['users', 'Akun: nama, username, email, role (admin/owner), aktif atau nonaktif'],
    ['suppliers', 'Data supplier, kode SUP-001 dan seterusnya'],
    ['purchaseInvoices', 'Invoice pembelian: supplier, tanggal, tempo, DPP, PPN, total'],
    ['purchasePayments', 'Pembayaran hutang ke supplier, per invoice pembelian'],
    ['counters', 'Nomor urut berikutnya, misalnya SO per tahun'],
], [60, 125, 840, 300], 14, [230, 610])

# 9. Teknis
slide('Info teknis dan hosting', '\n'.join([
    'Aplikasi web: Vue 3, Pinia, Vue Router, Tailwind CSS, dibangun dengan Vite',
    'Alamat: sinarmuktiabadi.my.id',
    'Rilis: unggah isi folder dist ke public_html lewat FTPS',
    '.htaccess mengarahkan semua alamat ke index.html (Apache mod_rewrite)',
    'Perintah pengembang: npm install, npm run dev, npm run build, npm run check',
    'Kode akses data terpusat di src/services, terpisah dari tampilan',
]))

# 10. Batasan
slide('Batasan saat ini dan usulan', '\n'.join([
    'Data tersimpan di browser (localStorage): tiap komputer punya data sendiri',
    'Data hilang bila data browser dihapus; belum ada backup otomatis',
    'Belum ada server: kata sandi demo harus diganti sebelum dipakai sungguhan',
    'Bukti transfer dikecilkan karena kuota penyimpanan browser',
    'Usulan: backend dan database server (misalnya MySQL), login aman, backup berkala',
    'Karena akses data sudah terpusat, pindah ke server tidak mengubah tampilan',
]))

# 11. Lampiran ERD
slide('Lampiran: diagram alur lengkap')
c('insert.picture', path=ALUR, rect=[30, 110, 900, 350])
slide('Lampiran: diagram relasi tabel')
c('insert.picture', path=ERD, rect=[60, 100, 840, 455])

c('slide.delete', index=0)  # slide kosong bawaan
open(os.path.join(D, 'deck.txt'), 'w', encoding='utf-8').write('\n'.join(L))
print(len(L), 'perintah')
