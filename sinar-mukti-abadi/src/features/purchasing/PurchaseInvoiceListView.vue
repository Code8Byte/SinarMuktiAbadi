<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import AppModal from '@/shared/components/AppModal.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import { db, find } from '@/services/db'
import { purchaseInvoiceRows, savePurchaseInvoice, deletePurchaseInvoice, computeTotals, PPN_RATE, supplierKenaPpn } from '@/services/purchasing'
import { addDaysIso } from '@/services/rekap'
import { toneClass } from '@/shared/utils/tone'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()
const router = useRouter()

/* ---------- Daftar kerja: setiap kotak = satu jenis pekerjaan ---------- */
const all = computed(() => purchaseInvoiceRows())
const hariIni = today()
const sepekan = addDaysIso(hariIni, 7)
const telat = (r) => r.outstanding > 0 && r.dueDate && r.dueDate < hariIni
const segera = (r) => r.outstanding > 0 && !telat(r) && (!r.dueDate || r.dueDate <= sepekan)

const KOTAK = [
  { key: 'telat', label: 'Lewat jatuh tempo', aksi: 'Bayar sekarang', tone: 'masalah', cek: telat, nilai: (r) => r.outstanding },
  { key: 'segera', label: 'Bayar 7 hari ini', aksi: 'Cash & jatuh tempo ≤ 7 hari', tone: 'perhatian', cek: segera, nilai: (r) => r.outstanding },
  { key: 'barang', label: 'Barang belum lengkap', aksi: 'Isi barang sesuai nota', tone: 'jalan', cek: (r) => r.next === 'barang', nilai: (r) => r.barangKurang },
  { key: 'hutang', label: 'Semua belum lunas', aksi: 'Total hutang', tone: 'netral', cek: (r) => r.outstanding > 0, nilai: (r) => r.outstanding },
  { key: 'selesai', label: 'Selesai', aksi: 'Barang lengkap & lunas', tone: 'selesai', cek: (r) => r.next === 'selesai', nilai: (r) => r.total },
]
const ringkas = computed(() => KOTAK.map((k) => {
  const list = all.value.filter(k.cek)
  return { ...k, jumlah: list.length, total: list.reduce((a, r) => a + k.nilai(r), 0) }
}))
// Buka di pekerjaan paling mendesak yang ada isinya.
const filter = ref(ringkas.value.find((k) => k.jumlah && k.key !== 'selesai')?.key || 'hutang')
const cari = ref('')

const rows = computed(() => {
  const k = cari.value.trim().toLowerCase()
  const kotak = KOTAK.find((x) => x.key === filter.value)
  return all.value
    .filter((r) => filter.value === 'semua' || kotak.cek(r))
    .filter((r) => !k || `${r.invoiceNo} ${r.supplierName}`.toLowerCase().includes(k))
    .sort((a, b) => String(a.dueDate || a.invoiceDate).localeCompare(String(b.dueDate || b.invoiceDate)))
})

function aksi(r) {
  router.push({ name: 'purchase-invoice-detail', params: { id: r.id }, query: r.next === 'bayar' ? { aksi: 'bayar' } : {} })
}
const LABEL_AKSI = { barang: 'Isi Barang', bayar: 'Bayar', selesai: 'Lihat' }

/* ---------- Catat / ubah nota ---------- */
const open = ref(false)
const editingId = ref(null)
const form = ref(blank())

function blank() {
  return { invoiceDate: today(), invoiceNo: '', supplierId: '', tempoDays: 30, dpp: null, note: '' }
}

const kenaPpn = computed(() => supplierKenaPpn(find('suppliers', form.value.supplierId)))
const preview = computed(() => computeTotals(form.value.dpp, kenaPpn.value))
const jatuhTempo = computed(() => (Number(form.value.tempoDays) > 0 ? addDaysIso(form.value.invoiceDate, form.value.tempoDays) : ''))

function create() {
  editingId.value = null
  form.value = blank()
  open.value = true
}

function edit(row) {
  editingId.value = row.id
  form.value = { invoiceDate: row.invoiceDate, invoiceNo: row.invoiceNo, supplierId: row.supplierId, tempoDays: row.tempoDays, dpp: row.dpp, note: row.note || '' }
  open.value = true
}

function submit() {
  const f = form.value
  if (!f.supplierId) return toast.error('Pilih supplier.')
  if (!f.invoiceNo.trim()) return toast.error('No. nota supplier wajib diisi.')
  if (Number(f.dpp) <= 0) return toast.error('Nilai nota harus lebih dari nol.')
  if (Number(f.tempoDays) < 0) return toast.error('Tempo tidak boleh minus.')
  const row = savePurchaseInvoice({ ...f, supplierId: Number(f.supplierId), dpp: Number(f.dpp), tempoDays: Number(f.tempoDays || 0) }, editingId.value)
  open.value = false
  if (editingId.value) return toast.success('Nota supplier diperbarui.')
  toast.success('Nota disimpan. Sekarang isi barangnya.')
  router.push({ name: 'purchase-invoice-detail', params: { id: row.id } })
}

async function hapus(row) {
  if (!(await konfirmasi(`Hapus nota "${row.invoiceNo}"?`))) return
  const res = deletePurchaseInvoice(row.id)
  res.ok ? toast.success('Nota dihapus.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Pembelian">
      <template #actions>
        <RouterLink class="btn-secondary" :to="{ name: 'payables' }">Hutang per Supplier</RouterLink>
        <button class="btn-primary" :disabled="!db.suppliers.length" @click="create">+ Catat Nota Supplier</button>
      </template>
    </PageHeader>

    <EmptyState v-if="!db.suppliers.length" title="Belum ada supplier" description="Tambahkan supplier dulu sebelum mencatat nota pembelian.">
      <RouterLink class="btn-primary" :to="{ name: 'suppliers' }">Tambah Supplier</RouterLink>
    </EmptyState>

    <template v-else>
      <!-- Daftar kerja -->
      <div class="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <button
          v-for="k in ringkas" :key="k.key" type="button"
          class="panel-tone px-4 py-3 pl-5 text-left transition"
          :class="[toneClass(k.tone), filter === k.key ? 'ring-2 ring-slate-900' : 'opacity-90 hover:opacity-100']"
          @click="filter = k.key"
        >
          <p class="text-[13px] font-semibold text-slate-700">{{ k.label }}</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">{{ k.jumlah }} <span class="text-sm font-medium text-slate-500">nota</span></p>
          <p v-if="k.jumlah" class="text-xs text-slate-500">{{ rupiah(k.total) }}</p>
        </button>
      </div>

      <div class="card">
        <div class="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3">
          <input v-model="cari" class="input max-w-sm flex-1" placeholder="Cari no. nota atau supplier…" />
          <button class="btn-sm" :class="filter === 'semua' ? 'btn-primary' : 'btn-secondary'" @click="filter = 'semua'">Tampilkan semua nota</button>

        </div>

        <ul class="divide-y divide-slate-200">
          <li v-for="r in rows" :key="r.id" class="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3.5 hover:bg-slate-50">
            <div class="min-w-[14rem] flex-1">
              <RouterLink class="font-semibold text-slate-900 hover:underline" :to="{ name: 'purchase-invoice-detail', params: { id: r.id } }">{{ r.supplierName }}</RouterLink>
              <p class="text-xs text-slate-500">Nota {{ r.invoiceNo }} · {{ tanggal(r.invoiceDate) }} · {{ r.tempoDays ? 'tempo ' + r.tempoDays + ' hari' : 'cash' }}</p>
            </div>

            <div class="w-40 text-sm">
              <p v-if="r.outstanding <= 0" class="font-semibold text-olive-700">Lunas</p>
              <p v-else-if="telat(r)" class="font-semibold text-rust-700">Telat sejak {{ tanggal(r.dueDate) }}</p>
              <p v-else-if="r.dueDate" class="text-slate-700">JT {{ tanggal(r.dueDate) }}</p>
              <p v-else class="text-slate-700">Cash</p>
              <p v-if="r.next === 'barang'" class="text-xs font-semibold text-accent-700">Barang kurang {{ rupiah(r.barangKurang) }}</p>
              <p v-else-if="r.paid > 0 && r.outstanding > 0" class="text-xs text-slate-500">sudah DP {{ rupiah(r.paid) }}</p>
            </div>

            <div class="w-36 text-right">
              <p class="text-xs text-slate-500">{{ r.outstanding > 0 ? 'Sisa hutang' : 'Total' }}</p>
              <p class="font-bold" :class="r.outstanding > 0 ? 'text-slate-900' : 'text-slate-500'">{{ rupiah(r.outstanding > 0 ? r.outstanding : r.total) }}</p>
            </div>

            <div class="flex w-56 items-center justify-end gap-1">
              <button class="btn-sm" :class="r.next === 'selesai' ? 'btn-secondary' : 'btn-primary'" @click="aksi(r)">{{ LABEL_AKSI[r.next] }}</button>
              <button class="btn-ghost btn-sm" @click="edit(r)">Ubah</button>
              <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(r)">Hapus</button>
            </div>
          </li>
          <li v-if="!rows.length" class="px-5 py-10 text-center text-slate-400">Kosong.</li>
        </ul>
      </div>
    </template>

    <AppModal v-model="open" :title="editingId ? 'Ubah Nota Supplier' : 'Catat Nota Supplier'">
      <form id="pi-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="submit">
        <div>
          <label class="label">Tgl. Nota</label>
          <input v-model="form.invoiceDate" class="input" type="date" />
        </div>
        <div>
          <label class="label">No. Nota Supplier</label>
          <input v-model.trim="form.invoiceNo" class="input" placeholder="D04826" />
        </div>
        <div class="sm:col-span-2">
          <label class="label">Supplier</label>
          <select v-model="form.supplierId" class="input">
            <option value="" disabled>Pilih supplier…</option>
            <option v-for="s in db.suppliers" :key="s.id" :value="s.id">{{ s.code }} · {{ s.name }}</option>
          </select>
        </div>
        <div>
          <label class="label">Tempo (hari)</label>
          <input v-model.number="form.tempoDays" class="input" type="number" min="0" step="1" />
          <div class="mt-1.5 flex gap-1">
            <button v-for="h in [0, 14, 30, 45]" :key="h" type="button" class="btn-sm" :class="Number(form.tempoDays) === h ? 'btn-primary' : 'btn-secondary'" @click="form.tempoDays = h">{{ h ? h + ' hari' : 'Cash' }}</button>
          </div>
        </div>
        <div>
          <label class="label">Jatuh Tempo</label>
          <p class="input bg-slate-50">{{ jatuhTempo ? tanggal(jatuhTempo) : 'Cash' }}</p>
        </div>
        <div>
          <label class="label">Nilai Nota {{ kenaPpn ? '(sebelum PPN)' : '' }}</label>
          <input v-model.number="form.dpp" class="input" type="number" min="0" step="1" placeholder="0" />
        </div>
        <div>
          <label class="label">Catatan</label>
          <input v-model.trim="form.note" class="input" placeholder="opsional" />
        </div>

        <div class="sm:col-span-2 rounded-lg bg-slate-50 p-4 text-sm">
          <template v-if="kenaPpn">
            <div class="flex justify-between py-0.5"><span class="text-slate-500">Nilai sebelum PPN</span><span>{{ rupiah(preview.dpp) }}</span></div>
            <div class="flex justify-between py-0.5"><span class="text-slate-500">PPN {{ Math.round(PPN_RATE * 100) }}%</span><span>{{ rupiah(preview.ppn) }}</span></div>
          </template>
          <div class="mt-1 flex justify-between border-t border-slate-200 pt-2 text-base font-semibold"><span>Total</span><span>{{ rupiah(preview.total) }}</span></div>
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="open = false">Batal</button>
        <button class="btn-primary" type="submit" form="pi-form">{{ editingId ? 'Simpan' : 'Simpan & Isi Barang' }}</button>
      </template>
    </AppModal>
  </div>
</template>
