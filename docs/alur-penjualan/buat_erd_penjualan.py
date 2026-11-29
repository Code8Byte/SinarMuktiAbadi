# ERD modul Penjualan SMA untuk FigCraft.
# Data aplikasi disimpan sebagai koleksi JSON di localStorage (src/services/db.js), bukan SQL.
# Baris yang tertanam (lines[], invoices[]) digambar sebagai tabel anak supaya relasinya terlihat;
# tanda "tertanam" menunjukkan bahwa di data aslinya ia array di dalam induknya.
#   python buat_erd_penjualan.py            -> tmp/erd.json
#   python buat_erd_penjualan.py konektor   -> tmp/erd-konektor.json
import json, sys, os

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tmp')
os.makedirs(D, exist_ok=True)

TW, GAPX = 350, 120
X0, Y0 = 60, 190
def colx(c): return X0 + c * (TW + GAPX)

# id, kolom, y, judul, baris (pk/fk ditandai di depan), warna
TABEL = [
    ('cus', 0, Y0, 'customers', ['PK  id', 'code  (SMA-001, ...)', 'name', 'address', 'pic', 'phone', 'npwp'], '#fed7aa'),
    ('itm', 0, 600, 'items  (barang gudang)', ['PK  id', 'code  (BRG-001, ...)', 'name, unit', 'purchaseInvoiceId  (asal beli)', 'qty, unitPrice, subtotal', 'qtyOut  (naik tiap kirim)'], '#e2e8f0'),
    ('so', 1, Y0, 'salesOrders', ['PK  id', 'soNo, soSeq', 'status  (open / close / cancel)', 'FK  customerId', 'orderDate, poNo, note', 'paymentTerm  (full / tempo / dp)', 'tempoDays', 'dpAmount', 'cicilanCount'], '#bfdbfe'),
    ('sol', 1, 640, 'salesOrderLines  (tertanam: lines[])', ['PK  id  (unik per SO)', 'FK  itemId  (boleh kosong)', 'description, unit', 'qty, unitPrice, unitCost', 'qtyDelivered'], '#dbeafe'),
    ('dn', 2, 440, 'deliveryNotes  (Surat Jalan)', ['PK  id', 'sjNo', 'FK  salesOrderId', 'batchNo  (tahap kirim)', 'deliveredAt', 'vehicle, note'], '#bbf7d0'),
    ('dnl', 2, 780, 'deliveryNoteLines  (tertanam: lines[])', ['FK  salesOrderLineId', 'qty'], '#dcfce7'),
    ('si', 3, Y0, 'salesInvoices', ['PK  id', 'invoiceNo  (NS)', 'FK  salesOrderId', 'FK  customerId', 'invoiceDate, dueDate', 'paymentType  (cash / tempo)', 'deliveryNoteIds[]  -> SJ (N:M)', 'scheduleKind, scheduleLabel', 'fakturStatus, fakturNo', 'dpp, ppn, total', 'ppnEnabled, note'], '#fde68a'),
    ('rp', 3, 760, 'receivablePayments', ['PK  id', 'FK  salesInvoiceId', 'paidAt', 'amount', 'method', 'bukti  (gambar dikecilkan)', 'note'], '#fef3c7'),
    ('bl', 4, 560, 'billingLetters  (Surat Tagihan)', ['PK  id', 'letterNo  (INV-SP)', 'FK  customerId', 'issuedAt', 'total', 'note'], '#fecaca'),
    ('bli', 4, Y0, 'billingLetterInvoices  (tertanam: invoices[])', ['FK  salesInvoiceId', 'invoiceNo, invoiceDate, dueDate', 'total', 'outstandingSnapshot  (sisa saat dicetak)'], '#fee2e2'),
]
TINGGI = lambda n: 70 + 26 * n

EDGES = [
    ('cus', 'so', '1 : N  customerId', 'elbow'),
    ('so', 'sol', '1 : N  (lines)', 'elbow'),
    ('itm', 'sol', '1 : N  itemId (opsional)', 'elbow'),
    ('so', 'dn', '1 : N  salesOrderId', 'elbow'),
    ('dn', 'dnl', '1 : N  (lines)', 'elbow'),
    ('sol', 'dnl', '1 : N  salesOrderLineId', 'elbow'),
    ('so', 'si', '1 : N  salesOrderId', 'elbow'),
    ('si', 'dn', 'N : M  deliveryNoteIds', 'elbow'),
    ('si', 'rp', '1 : N  salesInvoiceId', 'elbow'),
    ('bl', 'bli', '1 : N  (invoices)', 'straight'),
    ('bli', 'si', 'N : 1  salesInvoiceId', 'elbow'),
]
CATATAN = [
    'Penyimpanan: semua koleksi disimpan sebagai JSON di localStorage browser (kunci erp.sma.v5). Belum ada server atau SQL; lapisan aksesnya terpusat di src/services/.',
    'Nomor dokumen: SO memberi nomor urut (soSeq). Surat Jalan dan Invoice memakai nomor SO yang sama ditambah huruf tahap (A, B, ...); Surat Tagihan memakai nomor urut customer. Penghitung ada di koleksi counters.',
    'Saldo tidak disimpan. Sisa tagihan dihitung dari total invoice dikurangi jumlah receivablePayments; status SO (open / close) dihitung ulang tiap ada kirim, invoice, atau bayar.',
    'Pada SO berjadwal (DP / Tempo bercicilan), salesInvoices.deliveryNoteIds kosong: tagihan lahir dari jadwal, bukan dari surat jalan. Kebalikannya, SO biasa punya deliveryNoteIds yang terisi.',
    'customerId juga disalin ke salesInvoices dan billingLetters untuk mempercepat penagihan; sumber kebenarannya tetap salesOrders.customerId.',
]
CANVAS_W = colx(4) + TW + 60

if len(sys.argv) > 1 and sys.argv[1] == 'konektor':
    urutan = json.load(open(os.path.join(D, 'erd-edges.json'), encoding='utf-8'))['urutan']
    idl = {}
    for b in open(os.path.join(D, 'erd-hasil.jsonl'), encoding='utf-8-sig'):
        b = b.strip()
        if b:
            r = json.loads(b)
            if r.get('ok') and isinstance(r.get('result'), dict) and 'id' in r['result']:
                idl[r['step']] = r['result']['id']
    nid = {k: idl[v] for k, v in urutan.items() if v in idl}
    print('hilang:', [k for k in urutan if k not in nid])
    out = []
    for a, b, lab, gaya in EDGES:
        out.append({'command': 'board.connector', 'params': {'from': nid[a], 'to': nid[b], 'style': gaya, 'label': lab}})
    json.dump(out, open(os.path.join(D, 'erd-konektor.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('konektor:', len(out))
    sys.exit()

s = []


def t(cmd, **p):
    s.append({'command': cmd, 'params': p})


t('file.newBoard', name='ERD Penjualan SMA')
t('text.create', text='Struktur Database Penjualan — CV Sinar Mukti Abadi', x=60, y=44, props={'fontSize': 38, 'fill': '#0f172a'})
t('text.create', text='Tabel dan relasi dari Sales Order sampai Surat Tagihan. PK = kunci utama, FK = kunci asing. Garis diberi kardinalitas dan kolom penghubungnya.',
  x=60, y=100, width=CANVAS_W - 120, props={'fontSize': 18, 'fill': '#475569'})
urut = {}
for tid, c, y, judul, kolom, warna in TABEL:
    isi = judul.upper() + '\n' + '-' * 30 + '\n' + '\n'.join(kolom)
    urut[tid] = len(s)
    t('board.shape', shape='rectangle', x=colx(c), y=y, width=TW, height=TINGGI(len(kolom)), text=isi, color=warna)
ty = 1080
t('text.create', text='Catatan struktur', x=60, y=ty, props={'fontSize': 20, 'fill': '#0f172a'})
for i, cn in enumerate(CATATAN):
    t('text.create', text=f'{i + 1}.  {cn}', x=60, y=ty + 36 + i * 30, width=CANVAS_W - 120, props={'fontSize': 15, 'fill': '#334155'})
json.dump(s, open(os.path.join(D, 'erd.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump({'urutan': urut}, open(os.path.join(D, 'erd-edges.json'), 'w', encoding='utf-8'))
print('langkah', len(s), 'kanvas', CANVAS_W)
