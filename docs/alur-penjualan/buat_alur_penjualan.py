# Diagram alur Penjualan SMA untuk FigCraft (pola sama dengan puraoffset/dokumentasi).
#   python buat_alur_penjualan.py            -> tmp/alur.json
#   figcraft-cli run tmp/alur.json --out tmp/alur-kosong.figcraft > tmp/hasil.jsonl
#   python buat_alur_penjualan.py konektor   -> tmp/konektor.json (sambung antar kotak)
import json, sys, os

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tmp')
os.makedirs(D, exist_ok=True)

MARGIN = 60
COL0, COLSTEP = 450, 305
W, H = 250, 120
DW, DH = 280, 150
LANE_X, LANE_LABEL_W = MARGIN, 210
KOLOM = 10
CANVAS_W = COL0 + COLSTEP * (KOLOM - 1) + W // 2 + MARGIN

LANES = [  # kode, nama, keterangan, y, tinggi, warna
    ('A', 'ADMIN PENJUALAN', 'Bekerja di aplikasi', 230, 330, '#fff7ed'),
    ('B', 'LAPORAN & PENAGIHAN', 'Dibaca admin dan owner', 590, 330, '#eff6ff'),
    ('C', 'SISTEM', 'Berjalan otomatis', 950, 190, '#f0fdf4'),
]
LY = {k: y for k, _, _, y, _, _ in LANES}
LH = {k: h for k, _, _, _, h, _ in LANES}
WARNA = {'A': '#fed7aa', 'B': '#bfdbfe', 'C': '#bbf7d0', 'D': '#fde68a'}


def cx(c):
    return COL0 + COLSTEP * (c - 1)


def by(lane, t, baris):  # baris pecahan: -0.5 atas, 0.5 bawah
    return LY[lane] + (LH[lane] - t) / 2 + baris * (t + 20)


NODES = [
    ('a1', 'A', 1, 'roundedRectangle', 'Buat Sales Order:\npilih customer & barang,\nsepakati cara bayar', 0),
    ('d1', 'A', 2, 'diamond', 'Cara bayar\ndi SO?', 0),
    ('a2', 'A', 3, 'rectangle', 'Buat Surat Jalan\ntiap kirim barang\n(boleh bertahap)', -0.5),
    ('a3', 'A', 4, 'manualInput', 'Buat Invoice dari\nSurat Jalan yang\nbelum ditagih', -0.5),
    ('a4', 'A', 3, 'manualInput', 'Klik "Terbitkan\nJadwal Tagihan"\n(sekali klik)', 0.5),
    ('a5', 'A', 6, 'manualInput', 'Terima Bayar:\nper invoice, atau satu\ntransfer lintas cicilan', 0),
    ('a6', 'A', 8, 'manualInput', 'Buat Surat Tagihan\nuntuk invoice\nyang belum lunas', 0),
    ('b2', 'C', 3, 'predefinedProcess', 'Nilai SO dibagi:\nDP + cicilan, satu\ninvoice tiap angsuran', 0),
    ('b1', 'C', 4, 'database', 'Invoice terbit:\nnomor NS, PPN, jatuh\ntempo ikut SO', 0),
    ('b3', 'C', 6, 'predefinedProcess', 'Dialokasikan ke jatuh\ntempo terdekat dulu;\nlebih dari sisa ditolak', 0),
    ('b4', 'C', 9, 'database', 'SO otomatis CLOSE:\nkirim penuh, semua\ntertagih, sisa nol', 0),
    ('r1', 'B', 5, 'document', 'Piutang:\nPerlu Ditagih atau\nNunggak (lewat tempo)', -0.5),
    ('r2', 'B', 8, 'document', 'Surat Tagihan tercetak\n+ riwayat penagihan\n(saldo tidak berubah)', -0.5),
    ('r3', 'B', 7, 'document', 'Rekap Penjualan:\nsemua invoice, status\nfaktur & pembayaran', 0.5),
    ('r4', 'B', 9, 'document', 'Rekap Piutang:\nsisa per invoice\ndan per customer', 0.5),
]
EDGES = [
    ('a1', 'd1', '', 'straight'),
    ('d1', 'a2', 'Full / Tempo 1x', 'elbow'),
    ('d1', 'a4', 'DP / Tempo bercicilan', 'elbow'),
    ('a2', 'a3', '', 'straight'),
    ('a3', 'b1', 'invoice lahir', 'elbow'),
    ('a4', 'b2', '', 'straight'),
    ('b2', 'b1', 'per angsuran', 'elbow'),
    ('b1', 'r1', 'masuk Piutang', 'elbow'),
    ('r1', 'a5', 'customer membayar', 'elbow'),
    ('a5', 'b3', '', 'elbow'),
    ('b3', 'b4', 'sisa nol', 'elbow'),
    ('r1', 'a6', 'invoice belum lunas', 'elbow'),
    ('a6', 'r2', 'cetak', 'elbow'),
    ('r1', 'r3', 'data invoice', 'elbow'),
    ('r3', 'r4', '', 'straight'),
]
CATATAN = [
    'SO baru Close kalau invoice lunas. Surat jalan lengkap saja belum cukup.',
    'Pada SO berjadwal (DP atau Tempo bercicilan), surat jalan tetap dibuat tiap kirim tetapi hanya mencatat pengiriman; tagihan datang dari jadwal.',
    'Satu transfer bisa melunasi beberapa cicilan: dialokasikan ke jatuh tempo terdekat dulu, dan nominal melebihi total sisa ditolak.',
    'Surat Tagihan tidak mengubah saldo. Surat dengan customer, tanggal, dan invoice yang sama persis ditolak; admin diarahkan ke surat yang sudah ada.',
]

if len(sys.argv) > 1 and sys.argv[1] == 'konektor':
    urutan = json.load(open(os.path.join(D, 'edges.json'), encoding='utf-8'))['urutan']
    idl = {}
    for b in open(os.path.join(D, 'hasil.jsonl'), encoding='utf-8-sig'):
        b = b.strip()
        if b:
            r = json.loads(b)
            if r.get('ok') and isinstance(r.get('result'), dict) and 'id' in r['result']:
                idl[r['step']] = r['result']['id']
    nid = {k: idl[v] for k, v in urutan.items() if v in idl}
    print('hilang:', [k for k in urutan if k not in nid])
    out = []
    for a, b, lab, gaya in EDGES:
        p = {'from': nid[a], 'to': nid[b], 'style': gaya}
        if lab:
            p['label'] = lab
        out.append({'command': 'board.connector', 'params': p})
    json.dump(out, open(os.path.join(D, 'konektor.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('konektor:', len(out))
    sys.exit()

s = []


def t(cmd, **p):
    s.append({'command': cmd, 'params': p})


t('file.newBoard', name='Alur Penjualan SMA')
t('text.create', text='Alur Penjualan — CV Sinar Mukti Abadi', x=MARGIN, y=44, props={'fontSize': 38, 'fill': '#0f172a'})
t('text.create', text='Dari Sales Order sampai Surat Tagihan dan rekap. Cara bayar yang disepakati di SO menentukan apakah tagihan lahir dari surat jalan atau dari jadwal.',
  x=MARGIN, y=100, width=CANVAS_W - 2 * MARGIN, props={'fontSize': 18, 'fill': '#475569'})
for k, nama, ket, y, h, w in LANES:
    t('node.create', type='rectangle', x=LANE_X, y=y, width=CANVAS_W - 2 * MARGIN, height=h, name='Lajur ' + nama,
      props={'fill': w, 'stroke': '#cbd5e1', 'strokeWeight': 1, 'cornerRadius': 10})
    t('node.create', type='rectangle', x=LANE_X, y=y, width=LANE_LABEL_W, height=h, name='Judul ' + nama,
      props={'fill': '#ffffff', 'stroke': '#cbd5e1', 'strokeWeight': 1, 'cornerRadius': 10})
    t('text.create', text=nama, x=LANE_X + 20, y=y + h / 2 - 44, width=LANE_LABEL_W - 40, props={'fontSize': 17, 'fill': '#0f172a'})
    t('text.create', text=ket, x=LANE_X + 20, y=y + h / 2 + 26, width=LANE_LABEL_W - 40, props={'fontSize': 13, 'fill': '#64748b'})
urut = {}
for nid, lane, col, bentuk, teks, baris in NODES:
    w, h = (DW, DH) if bentuk == 'diamond' else ((268, 152) if lane == 'C' else (W, H))
    urut[nid] = len(s)
    t('board.shape', shape=bentuk, x=cx(col) - w / 2, y=by(lane, h, baris), width=w, height=h, text=teks,
      color=WARNA['D'] if bentuk == 'diamond' else WARNA[lane])
ty = LY['C'] + LH['C'] + 30
t('text.create', text='Yang sering keliru', x=MARGIN, y=ty, props={'fontSize': 20, 'fill': '#0f172a'})
for i, c in enumerate(CATATAN):
    t('text.create', text=f'{i + 1}.  {c}', x=MARGIN, y=ty + 36 + i * 30, width=CANVAS_W - 2 * MARGIN, props={'fontSize': 15, 'fill': '#334155'})
json.dump(s, open(os.path.join(D, 'alur.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump({'urutan': urut}, open(os.path.join(D, 'edges.json'), 'w', encoding='utf-8'))
print('langkah', len(s), 'kanvas', CANVAS_W)
