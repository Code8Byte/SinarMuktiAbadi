<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { db, find } from '@/services/db'
import {
  itemsOf, paymentsOf, invoiceSummary, supplierOf,
  recordPurchasePayment, deletePurchasePayment, saveItems, updateItem, deleteItem, itemStock, tahapNota, namaMirip, samakanNama,
} from '@/services/purchasing'
import { toneClass } from '@/shared/utils/tone'
import { labelPembayaran, cashAccountLabel, tempoHari } from '@/services/rekap'
import { features } from '@/config/company'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'

const route = useRoute()
const toast = useToast()
const { can } = usePermission()

const invoice = computed(() => find('purchaseInvoices', route.params.id))
const supplier = computed(() => supplierOf(invoice.value))
const summary = computed(() => (invoice.value ? invoiceSummary(invoice.value) : null))
const items = computed(() => (invoice.value ? itemsOf(invoice.value.id) : []))
const payments = computed(() =>
  invoice.value ? [...paymentsOf(invoice.value.id)].sort((a, b) => String(a.paidAt).localeCompare(String(b.paidAt)) || a.id - b.id) : [],
)
const ket = computed(() => labelPembayaran(payments.value, invoice.value?.total || 0))
const tempo = computed(() => invoice.value?.tempoDays ?? tempoHari(invoice.value?.invoiceDate, invoice.value?.dueDate))
const overdue = computed(() => summary.value?.outstanding > 0 && invoice.value.dueDate && invoice.value.dueDate < today())
const itemTotal = computed(() => items.value.reduce((a, i) => a + Number(i.subtotal || 0), 0))

/* Barang: beberapa baris sekaligus, langsung di halaman ini */
const blankRow = () => ({ name: '', unit: 'pcs', qty: 1, unitPrice: null })
const rows = ref([blankRow()])
const draftTotal = computed(() => rows.value.reduce((a, r) => a + Number(r.qty || 0) * Number(r.unitPrice || 0), 0))

function simpanBarang() {
  const valid = rows.value.filter((r) => r.name.trim() && Number(r.qty) > 0)
  if (!valid.length) return toast.error('Isi minimal satu barang: nama dan qty.')
  const res = saveItems(invoice.value.id, valid.map((r) => ({ ...r, unitPrice: Number(r.unitPrice || 0) })))
  if (!res.ok) return toast.error(res.message)
  toast.success(`${valid.length} barang disimpan.`)
  rows.value = [blankRow()]
}

// Saran nama dari barang lama supaya penamaan seragam; nama sama (abaikan huruf besar) dipakai sekali, yang terakhir menang.
const namaLama = computed(() => {
  const m = new Map()
  db.items.forEach((i) => i.name && m.set(i.name.toLowerCase(), i))
  return [...m.values()]
})
// r.bukanMirip: nama yang sudah dinyatakan "barang beda", supaya peringatannya tidak muncul lagi.
const miripDengan = (r) => (r.name ? namaLama.value.find((i) => namaMirip(r.name, i.name) && i.name !== r.bukanMirip) : null)
function pakaiNamaLama(r) { r.name = miripDengan(r).name; isiSatuan(r) }
async function pakaiNamaBaru(r) {
  const lama = miripDengan(r).name
  if (!(await konfirmasi(`Ganti nama semua barang "${lama}" menjadi "${r.name}"?`))) return
  samakanNama(lama, r.name)
}
function isiSatuan(r) {
  const lama = namaLama.value.find((i) => i.name.toLowerCase() === r.name.toLowerCase())
  if (lama?.unit) r.unit = lama.unit
}

const ubah = ref(null)
async function simpanUbah() {
  const item = find('items', ubah.value.id)
  if (Number(item?.qtyOut) > 0 && ubah.value.name.toLowerCase() !== item.name.toLowerCase()
    && !(await konfirmasi(`Barang ini sudah keluar ${item.qtyOut}. Sisa stoknya pindah ke nama "${ubah.value.name}". Lanjut?`))) return
  const res = updateItem(ubah.value.id, ubah.value)
  if (!res.ok) return toast.error(res.message)
  toast.success('Barang diubah.')
  ubah.value = null
}

async function hapusItem(item) {
  if (!(await konfirmasi(`Hapus barang "${item.name}"?`))) return
  const res = deleteItem(item.id)
  res.ok ? toast.success('Barang dihapus.') : toast.error(res.message)
}

/* Pembayaran */
const payOpen = ref(false)
const payForm = ref({})
const ketBaru = computed(() => (Number(payForm.value.amount) >= summary.value?.outstanding ? 'Lunas' : `DP-${payments.value.length + 1}`))

function openPay() {
  const terakhir = payments.value.at(-1)
  payForm.value = { paidAt: today(), amount: summary.value.outstanding, cashAccountId: terakhir?.cashAccountId || db.cashAccounts[0]?.id, note: '' }
  payOpen.value = true
}

function submitPay() {
  const res = recordPurchasePayment({ ...payForm.value, purchaseInvoiceId: invoice.value.id, amount: Number(payForm.value.amount) })
  if (!res.ok) return toast.error(res.message)
  toast.success('Pembayaran dicatat.')
  payOpen.value = false
}

const tahapan = computed(() => {
  const t = tahapNota(invoice.value, summary.value)
  const s = summary.value
  return [
    { label: 'Nota dicatat', keadaan: 'selesai', ket: tanggal(invoice.value.invoiceDate) },
    ...(features.inventoryItems ? [{ label: 'Barang', keadaan: items.value.length ? 'selesai' : 'belum', ket: items.value.length ? rupiah(itemTotal.value) : 'belum ada' }] : []),
    { label: 'Dibayar', keadaan: s.outstanding <= 0 ? 'selesai' : s.paid > 0 ? 'jalan' : 'belum', ket: s.outstanding <= 0 ? 'lunas' : s.paid > 0 ? `DP ${rupiah(s.paid)}` : 'belum' },
  ]
})
const TONE = { selesai: 'selesai', jalan: 'jalan', belum: 'netral' }
const IKON = { selesai: '✔', jalan: '◐', belum: '○' }
const next = computed(() => tahapNota(invoice.value, summary.value).next)
const barangEl = ref(null)
const fokusBarang = () => barangEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })

// Dari tombol "Bayar" di daftar: langsung buka form bayar.
onMounted(() => {
  if (route.query.aksi === 'bayar' && invoice.value && summary.value.outstanding > 0 && can('purchase.payment.record')) openPay()
})

async function hapusPayment(p) {
  if (!(await konfirmasi('Hapus pembayaran ini?'))) return
  deletePurchasePayment(p.id)
  toast.success('Pembayaran dihapus.')
}
</script>

<template>
  <div v-if="!invoice" class="card-pad text-center text-slate-500">Nota tidak ditemukan.</div>
  <div v-else>
    <PageHeader :title="'Nota ' + invoice.invoiceNo" :subtitle="supplier?.name">
      <template #actions>
        <RouterLink class="btn-secondary" :to="{ name: 'purchase-invoices' }">← Daftar Nota</RouterLink>
      </template>
    </PageHeader>

    <!-- Tahapan + langkah berikutnya, sama seperti halaman SO -->
    <div class="panel-tone tone-brand mb-3 px-5 py-4 pl-6">
      <ol class="flex flex-wrap items-stretch gap-y-3">
        <li v-for="(t, idx) in tahapan" :key="t.label" class="flex min-w-[8.5rem] flex-1 items-center gap-2">
          <div class="flex min-w-0 flex-col items-start gap-1">
            <span class="chip-tone" :class="toneClass(TONE[t.keadaan])"><span aria-hidden="true">{{ IKON[t.keadaan] }}</span> {{ idx + 1 }}. {{ t.label }}</span>
            <span class="truncate pl-1 text-xs text-slate-500">{{ t.ket }}</span>
          </div>
          <div v-if="idx < tahapan.length - 1" class="mb-4 hidden h-px flex-1 sm:block" :class="tahapan[idx + 1].keadaan === 'belum' ? 'bg-slate-200' : 'bg-brand-300'" />
        </li>
      </ol>
    </div>
    <div class="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3">
      <span class="text-sm font-semibold text-slate-700">Langkah berikutnya:</span>
      <button v-if="next === 'barang'" class="btn-primary btn-sm" @click="fokusBarang">Isi barang</button>
      <button v-if="next !== 'selesai' && summary.outstanding > 0 && can('purchase.payment.record')" class="btn-sm" :class="next === 'bayar' ? 'btn-primary' : 'btn-secondary'" @click="openPay">Bayar supplier</button>
      <span v-if="next === 'selesai'" class="text-sm font-semibold text-olive-700">Selesai</span>
    </div>

    <!-- Angka penting di atas -->
    <div class="mb-6 grid gap-4 sm:grid-cols-3">
      <div class="card-pad">
        <p class="text-xs text-slate-500">Total nota</p>
        <p class="text-xl font-semibold">{{ rupiah(invoice.total) }}</p>
        <p class="text-xs text-slate-500">{{ invoice.ppn ? `termasuk PPN ${rupiah(invoice.ppn)}` : 'tanpa PPN' }}</p>
      </div>
      <div class="card-pad">
        <p class="text-xs text-slate-500">Sudah dibayar</p>
        <p class="text-xl font-semibold text-olive-700">{{ rupiah(summary.paid) }}</p>
        <p class="text-xs text-slate-500">{{ payments.length }} kali bayar</p>
      </div>
      <div class="card-pad" :class="summary.outstanding > 0 ? 'ring-2 ring-accent-300' : ''">
        <p class="text-xs text-slate-500">Sisa hutang</p>
        <p class="text-xl font-semibold" :class="summary.outstanding > 0 ? 'text-rust-700' : 'text-olive-700'">
          {{ summary.outstanding > 0 ? rupiah(summary.outstanding) : 'Lunas' }}
        </p>
        <p class="text-xs" :class="overdue ? 'font-semibold text-rust-700' : 'text-slate-500'">
          <template v-if="!tempo">Cash</template>
          <template v-else>Tempo {{ tempo }} hari · jatuh tempo {{ tanggal(invoice.dueDate) }}{{ overdue ? ' (lewat)' : '' }}</template>
        </p>
      </div>
    </div>

    <div class="card-pad mb-6">
      <dl class="grid gap-4 text-sm sm:grid-cols-4">
        <div><dt class="text-slate-500">Tgl. Nota</dt><dd class="font-medium">{{ tanggal(invoice.invoiceDate) }}</dd></div>
        <div><dt class="text-slate-500">Supplier</dt><dd class="font-medium">{{ supplier?.code }} · {{ supplier?.name }}</dd></div>
        <div><dt class="text-slate-500">Rekening supplier</dt><dd class="font-medium">{{ supplier?.bankAccount || '-' }}</dd></div>
        <div><dt class="text-slate-500">Catatan</dt><dd class="font-medium">{{ invoice.note || '-' }}</dd></div>
      </dl>
    </div>

    <!-- 1. Barang -->
    <div v-if="features.inventoryItems" ref="barangEl" class="card mb-6 scroll-mt-20">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">1 · Barang</h2>
        <p class="text-xs">
          <span class="font-semibold text-slate-700">Total barang {{ rupiah(itemTotal) }}</span>
        </p>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Kode</th><th>Nama Barang</th><th class="text-right">Qty</th><th class="text-right">Harga Satuan</th><th class="text-right">Subtotal</th><th class="text-right">Sisa Stok</th><th></th></tr></thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td class="font-mono text-xs text-slate-500">{{ item.code }}</td>
              <td v-if="ubah?.id === item.id"><input v-model.trim="ubah.name" class="input" list="nama-barang-lama" aria-label="Nama barang" />
                <div v-if="miripDengan(ubah)" class="mt-1 rounded border border-amber-300 bg-amber-50 p-2 text-xs">
                  <p class="mb-1 text-slate-700">Mirip barang lama "<b>{{ miripDengan(ubah).name }}</b>". Barang yang sama?</p>
                  <div class="flex flex-wrap gap-1">
                    <button type="button" class="btn-secondary btn-sm" @click="pakaiNamaLama(ubah)">A · Pakai "{{ miripDengan(ubah).name }}"</button>
                    <button type="button" class="btn-ghost btn-sm" @click="ubah.bukanMirip = miripDengan(ubah).name">Barang beda</button>
                  </div>
                </div></td>
              <td v-else class="font-medium text-slate-800">{{ item.name }}</td>
              <template v-if="ubah?.id === item.id">
                <td class="text-right"><input v-model.number="ubah.qty" class="input w-20" type="number" min="0" /> {{ item.unit }}</td>
                <td class="text-right"><input v-model.number="ubah.unitPrice" class="input w-36" type="number" min="0" /></td>
              </template>
              <template v-else>
                <td class="text-right">{{ item.qty }} {{ item.unit }}</td>
                <td class="text-right">{{ rupiah(item.unitPrice) }}</td>
              </template>
              <td class="text-right">{{ rupiah(item.subtotal) }}</td>
              <td class="text-right">{{ itemStock(item) }}</td>
              <td class="text-right">
                <template v-if="ubah?.id === item.id">
                  <button class="btn-primary btn-sm" @click="simpanUbah">Simpan</button>
                  <button class="btn-ghost btn-sm" @click="ubah = null">Batal</button>
                </template>
                <button v-else-if="can('item.manage')" class="btn-ghost btn-sm" @click="ubah = { id: item.id, name: item.name, qty: item.qty, unitPrice: item.unitPrice }">Ubah</button>
                <button v-if="can('item.manage') && ubah?.id !== item.id" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapusItem(item)">Hapus</button>
              </td>
            </tr>
          </tbody>
          <tbody v-if="can('item.manage')" class="bg-slate-50">
            <tr v-for="(r, idx) in rows" :key="'n' + idx">
              <td class="text-xs text-slate-400">baru</td>
              <td><input v-model.trim="r.name" class="input" list="nama-barang-lama" placeholder="Nama barang" @change="isiSatuan(r)" />
                <div v-if="miripDengan(r)" class="mt-1 rounded border border-amber-300 bg-amber-50 p-2 text-xs">
                  <p class="mb-1 text-slate-700">Mirip barang lama "<b>{{ miripDengan(r).name }}</b>". Barang yang sama?</p>
                  <div class="flex flex-wrap gap-1">
                    <button type="button" class="btn-secondary btn-sm" @click="pakaiNamaLama(r)">A · Pakai "{{ miripDengan(r).name }}"</button>
                    <button type="button" class="btn-secondary btn-sm" @click="pakaiNamaBaru(r)">B · Pakai "{{ r.name }}"</button>
                    <button type="button" class="btn-ghost btn-sm" @click="r.bukanMirip = miripDengan(r).name">Barang beda</button>
                  </div>
                </div></td>
              <td><div class="flex gap-1"><input v-model.number="r.qty" class="input w-20" type="number" min="0" /><input v-model.trim="r.unit" class="input w-20" /></div></td>
              <td><input v-model.number="r.unitPrice" class="input w-36" type="number" min="0" placeholder="0" /></td>
              <td class="text-right">{{ rupiah(Number(r.qty || 0) * Number(r.unitPrice || 0)) }}</td>
              <td></td>
              <td class="text-right"><button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="rows.length > 1 ? rows.splice(idx, 1) : (rows[0] = blankRow())">Hapus</button></td>
            </tr>
            <tr>
              <td colspan="7">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <button class="btn-secondary btn-sm" @click="rows.push(blankRow())">+ Tambah baris</button>
                  <div class="flex items-center gap-3">
                    <span class="text-sm text-slate-500">Baris baru: {{ rupiah(draftTotal) }}</span>
                    <button class="btn-primary btn-sm" @click="simpanBarang">Simpan Barang</button>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <datalist id="nama-barang-lama"><option v-for="i in namaLama" :key="i.id" :value="i.name" /></datalist>
      </div>
    </div>

    <!-- 2. Pembayaran -->
    <div class="card">
      <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 class="text-sm font-semibold text-slate-800">{{ features.inventoryItems ? '2 · ' : '' }}Pembayaran</h2>
        </div>
        <button v-if="can('purchase.payment.record') && summary.outstanding > 0" class="btn-secondary btn-sm" @click="openPay">+ Bayar</button>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Tanggal</th><th>Ket</th><th>Dari Kas / Bank</th><th>Catatan</th><th class="text-right">Jumlah</th><th></th></tr></thead>
          <tbody>
            <tr v-for="p in payments" :key="p.id">
              <td>{{ tanggal(p.paidAt) }}</td>
              <td><StatusBadge :status="ket.get(p.id) === 'Lunas' ? 'lunas' : 'dp'" :label="ket.get(p.id)" /></td>
              <td>{{ cashAccountLabel(p) }}</td>
              <td class="text-slate-500">{{ p.note || '-' }}</td>
              <td class="text-right font-medium">{{ rupiah(p.amount) }}</td>
              <td class="text-right">
                <button v-if="can('purchase.payment.record')" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapusPayment(p)">Hapus</button>
              </td>
            </tr>
            <tr v-if="!payments.length"><td colspan="6" class="py-8 text-center text-slate-400">Belum ada.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <AppModal v-model="payOpen" title="Bayar Supplier" size="sm">
      <form id="pay-form" class="space-y-4" @submit.prevent="submitPay">
        <p class="rounded-lg bg-slate-50 px-3 py-2 text-sm">
          Sisa hutang <span class="font-semibold">{{ rupiah(summary.outstanding) }}</span>
          <template v-if="supplier?.bankAccount"><br /><span class="text-slate-500">Rekening: {{ supplier.bankAccount }}</span></template>
        </p>
        <div>
          <label class="label">Tanggal Bayar</label>
          <input v-model="payForm.paidAt" class="input" type="date" />
        </div>
        <div>
          <label class="label">Jumlah</label>
          <input v-model.number="payForm.amount" class="input" type="number" min="0" step="1" />
          <p class="mt-1 text-xs text-slate-500">{{ ketBaru }}</p>
        </div>
        <div>
          <label class="label">Dibayar dari</label>
          <select v-model="payForm.cashAccountId" class="input">
            <option v-for="a in db.cashAccounts" :key="a.id" :value="a.id">{{ a.code }} · {{ a.name }}</option>
          </select>
        </div>
        <div>
          <label class="label">Catatan</label>
          <input v-model.trim="payForm.note" class="input"  />
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="payOpen = false">Batal</button>
        <button class="btn-primary" type="submit" form="pay-form">Simpan Pembayaran</button>
      </template>
    </AppModal>
  </div>
</template>
