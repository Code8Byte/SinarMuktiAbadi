<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import AppModal from '@/shared/components/AppModal.vue'
import SoPipeline from './components/SoPipeline.vue'
import SalesInvoiceFormModal from './components/SalesInvoiceFormModal.vue'
import ReceivablePaymentModal from './components/ReceivablePaymentModal.vue'
import BillingLetterFormModal from './components/BillingLetterFormModal.vue'
import { db, find } from '@/services/db'
import {
  customerOf, soTotal, lineRemaining, deliveryNotesOfSo,
  createDeliveryNote, deleteDeliveryNote, deliveryNoteValue, cancelSalesOrder,
  soBilling, salesInvoicesOfSo, uninvoicedDeliveryNotes, salesInvoiceSummary, setSoFaktur,
  soTerms, soPakaiJadwal, terbitkanJadwalTagihan, soPaymentStatus, rincianBukaKembali, bukaKembaliSo, soLangkah,
  deleteSalesInvoice, billingLettersOfInvoice,
} from '@/services/sales'
import { tahapLabel } from '@/services/numbering'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { features } from '@/config/company'
import { useToast } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { can } = usePermission()

const so = computed(() => find('salesOrders', route.params.id))
const customer = computed(() => (so.value ? customerOf(so.value) : null))
const deliveries = computed(() => (so.value ? deliveryNotesOfSo(so.value.id) : []))
const billing = computed(() => (so.value ? soBilling(so.value) : null))
const invoices = computed(() => (so.value ? salesInvoicesOfSo(so.value.id) : []))
const terms = computed(() => (so.value ? soTerms(so.value) : null))
const pakaiJadwal = computed(() => (so.value ? soPakaiJadwal(so.value) : false))
const jadwalSudahTerbit = computed(() => pakaiJadwal.value && invoices.value.length > 0)

function terbitkanJadwal() {
  const res = terbitkanJadwalTagihan(so.value.id, { invoiceDate: today() })
  res.ok
    ? toast.success(`${res.rows.length} tagihan diterbitkan sesuai kesepakatan SO.`)
    : toast.error(res.message)
}

function lineTahap(line) {
  const hit = deliveries.value.filter((sj) => sj.lines.some((l) => l.salesOrderLineId === line.id && Number(l.qty) > 0))
  return hit.map((sj) => tahapLabel(sj.batchNo)).join(', ') || '-'
}

const sjOpen = ref(false)
const sjForm = ref({ deliveredAt: today(), penerima: '', note: '', lines: [] })

function openSj() {
  sjForm.value = {
    deliveredAt: today(),
    penerima: customer.value?.pic || '',
    note: '',
    lines: so.value.lines.map((l) => ({ salesOrderLineId: l.id, description: l.description, unit: l.unit, sisa: lineRemaining(l), qty: lineRemaining(l) })),
  }
  sjOpen.value = true
}

function submitSj() {
  const res = createDeliveryNote({
    salesOrderId: so.value.id,
    deliveredAt: sjForm.value.deliveredAt,
    penerima: sjForm.value.penerima,
    note: sjForm.value.note,
    lines: sjForm.value.lines.map((l) => ({ salesOrderLineId: l.salesOrderLineId, qty: Number(l.qty || 0) })),
  })
  if (!res.ok) return toast.error(res.message)
  toast.success(`Surat jalan ${res.row.sjNo} dibuat.`)
  sjOpen.value = false
}

async function hapusInvoice(inv) {
  const surat = billingLettersOfInvoice(inv.id).map((l) => l.letterNo).join(', ')
  const teks = `Hapus nota ${inv.invoiceNo}? Surat jalannya kembali belum diinvoice.` + (surat ? ` Surat tagihan ${surat} ditandai batal untuk nota ini.` : '')
  if (!(await konfirmasi(teks))) return
  const res = deleteSalesInvoice(inv.id)
  res.ok ? toast.success('Nota dihapus.') : toast.error(res.message)
}

async function hapusSj(sj) {
  if (!(await konfirmasi(`Hapus surat jalan ${sj.sjNo}? Qty terkirim akan dikembalikan.`))) return
  const res = deleteDeliveryNote(sj.id)
  res.ok ? toast.success('Surat jalan dihapus.') : toast.error(res.message)
}

async function batalkan() {
  if (!(await konfirmasi(`Batalkan ${so.value.soNo}?`))) return
  const res = cancelSalesOrder(so.value.id)
  res.ok ? toast.success('Sales Order dibatalkan.') : toast.error(res.message)
}

// Buka kembali SO: hapus invoice (beserta pembayaran & status faktur) supaya SO bisa diubah.
const bukaOpen = ref(false)
const rincianBuka = ref(null)

function mintaBukaKembali() {
  rincianBuka.value = rincianBukaKembali(so.value.id)
  bukaOpen.value = true
}

function konfirmasiBukaKembali() {
  const res = bukaKembaliSo(so.value.id)
  bukaOpen.value = false
  if (!res.ok) return toast.error(res.message)
  toast.success(`SO dibuka kembali: ${res.invoiceCount} invoice dan ${res.paymentCount} pembayaran dihapus. SO sekarang bisa diubah.`)
}

const invOpen = ref(false)
const invEditingId = ref(null)
const payOpen = ref(false)
const soPayOpen = ref(false)
const suratOpen = ref(false)
const payTarget = ref(null)

const belumDiinvoice = computed(() => (so.value ? uninvoicedDeliveryNotes(so.value.id) : []))

function buatInvoice() {
  invEditingId.value = null
  invOpen.value = true
}

function ubahInvoice(inv) {
  invEditingId.value = inv.id
  invOpen.value = true
}

// Faktur ditandai sekali di SO (satu SO bisa beberapa invoice) dan menentukan Close/Open.
function tandaiFaktur(status) {
  const res = setSoFaktur(so.value.id, status)
  res.ok
    ? toast.success(status === 'sudah' ? 'SO ditandai sudah faktur. Status SO: Close.' : 'SO ditandai belum faktur. Status SO: Open.')
    : toast.error(res.message)
}

function terimaBayar(inv) {
  payTarget.value = inv
  payOpen.value = true
}

// Satu tagihan bersisa: bayar tagihan itu. Lebih dari satu: bayar di tingkat SO (bisa beberapa sekaligus).
function bayarSo() {
  const bersisa = invoices.value.filter((i) => salesInvoiceSummary(i).outstanding > 0)
  bersisa.length === 1 ? terimaBayar(bersisa[0]) : (soPayOpen.value = true)
}

const langkah = computed(() => (so.value ? soLangkah(so.value) : 'batal'))
const menuLain = ref(false)

function suratTagihan(inv) {
  payTarget.value = inv
  suratOpen.value = true
}

// Dipanggil dari kartu papan kerja: /penjualan/sales-order/1?aksi=sj
// Query dibersihkan sesudahnya supaya refresh tidak membuka modal lagi.
onMounted(() => {
  const aksi = route.query.aksi
  if (!aksi || !so.value) return
  if (aksi === 'sj' && sisaTotal.value > 0) openSj()
  if (aksi === 'nota' && belumDiinvoice.value.length) buatInvoice()
  if (aksi === 'bayar' && billing.value.sisa > 0 && can('receivable.record')) bayarSo()
  router.replace({ name: 'sales-order-detail', params: { id: route.params.id } })
})

const sisaTotal = computed(() => (so.value ? so.value.lines.reduce((a, l) => a + lineRemaining(l), 0) : 0))

// Baris "Langkah berikutnya" hanya memuat aksi tingkat SO. Terima Bayar dan Surat
// Tagihan milik satu invoice tertentu, jadi tetap di barisnya di tabel Invoice.
const adaAksiKirim = computed(() => can('sj.manage') && sisaTotal.value > 0)
const adaAksiInvoice = computed(() => can('invoice.create') && !pakaiJadwal.value && belumDiinvoice.value.length > 0)
const adaAksiJadwal = computed(() => can('invoice.create') && pakaiJadwal.value && !jadwalSudahTerbit.value && so.value.lines.length > 0)
</script>

<template>
  <div v-if="!so" class="card-pad text-center text-slate-500">Sales Order tidak ditemukan.</div>
  <div v-else>
    <PageHeader :title="customer?.name || 'Sales Order'" :subtitle="'SO ' + so.soNo + ' · ' + tanggal(so.orderDate) + (so.poNo ? ' · PO ' + so.poNo : '')">
      <template #actions>
        <RouterLink class="btn-secondary" :to="{ name: 'sales-orders' }">← Daftar SO</RouterLink>
        <RouterLink v-if="can('so.edit') && so.status === 'open' && !billing.invoiceCount" class="btn-secondary" :to="{ name: 'sales-order-edit', params: { id: so.id } }">Ubah SO</RouterLink>
        <div v-if="(can('so.edit') && so.status !== 'cancel' && billing.invoiceCount) || (can('so.cancel') && so.status === 'open' && !deliveries.length)" class="relative">
          <button class="btn-ghost" @click="menuLain = !menuLain">Lainnya ▾</button>
          <div v-if="menuLain" class="absolute right-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-lg border border-slate-200 bg-surface py-1 shadow-lg" @click="menuLain = false">
            <button v-if="can('so.edit') && so.status !== 'cancel' && billing.invoiceCount" class="block w-full px-4 py-2 text-left text-sm hover:bg-slate-100" @click="mintaBukaKembali">
              Buka kembali SO
            </button>
            <button v-if="can('so.cancel') && so.status === 'open' && !deliveries.length" class="block w-full px-4 py-2 text-left text-sm text-rose-600 hover:bg-rose-50" @click="batalkan">Batalkan SO</button>
          </div>
        </div>
      </template>
    </PageHeader>

    <SoPipeline :so="so" />

    <!-- Satu tombol utama: langkah berikutnya -->
    <div v-if="so.status !== 'cancel'" class="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3">
      <span class="text-sm font-semibold text-slate-700">Langkah berikutnya:</span>
      <button v-if="adaAksiJadwal" class="btn-sm" :class="langkah === 'jadwal' ? 'btn-primary' : 'btn-secondary'" @click="terbitkanJadwal">Terbitkan tagihan {{ terms.label }}</button>
      <button v-if="adaAksiKirim" class="btn-sm" :class="langkah === 'kirim' ? 'btn-primary' : 'btn-secondary'" @click="openSj">Kirim barang (sisa {{ sisaTotal }})</button>
      <button v-if="adaAksiInvoice" class="btn-sm" :class="langkah === 'nota' ? 'btn-primary' : 'btn-secondary'" @click="buatInvoice">Buat nota dari {{ belumDiinvoice.length }} surat jalan</button>
      <button v-if="features.ppn && langkah === 'faktur' && can('invoice.edit')" class="btn-primary btn-sm" @click="tandaiFaktur('sudah')">Tandai sudah faktur</button>
      <button v-if="can('receivable.record') && billing.sisa > 0" class="btn-sm" :class="langkah === 'bayar' ? 'btn-primary' : 'btn-secondary'" @click="bayarSo">Terima bayar ({{ rupiah(billing.sisa) }})</button>
      <span v-if="langkah === 'selesai'" class="text-sm font-semibold text-olive-700">Selesai</span>
    </div>

    <!-- Angka penting -->
    <div class="mt-6 grid gap-4 sm:grid-cols-3">
      <div class="card-pad">
        <p class="text-xs text-slate-500">Nilai SO</p>
        <p class="text-xl font-semibold">{{ rupiah(soTotal(so)) }}</p>
        <p class="text-xs text-slate-500">{{ so.lines.length }} barang · {{ sisaTotal ? 'sisa ' + sisaTotal + ' belum dikirim' : 'semua terkirim' }}</p>
      </div>
      <div class="card-pad">
        <p class="text-xs text-slate-500">Sudah ditagih</p>
        <p class="text-xl font-semibold">{{ rupiah(billing.ditagih) }}</p>
        <p class="text-xs text-slate-500">{{ billing.invoiceCount }} nota{{ features.ppn ? ' · termasuk PPN' : '' }}</p>
      </div>
      <div class="card-pad" :class="billing.sisa > 0 ? 'ring-2 ring-accent-300' : ''">
        <p class="text-xs text-slate-500">Sisa tagihan</p>
        <p class="text-xl font-semibold" :class="billing.sisa > 0 ? 'text-rust-700' : 'text-olive-700'">{{ billing.invoiceCount ? (billing.sisa > 0 ? rupiah(billing.sisa) : 'Lunas') : '—' }}</p>
        <p class="text-xs text-slate-500">
          {{ terms.label }}<template v-if="terms.kind === 'dp'"> · DP {{ rupiah(terms.dpAmount) }}</template><template v-if="terms.kind !== 'full'"> · {{ terms.cicilanCount > 1 ? terms.cicilanCount + 'x cicilan' : 'sekali bayar' }} tiap {{ terms.tempoDays }} hari</template>
        </p>
      </div>
    </div>

    <div class="card-pad mt-4">
      <dl class="grid gap-4 text-sm sm:grid-cols-4">
        <div><dt class="text-slate-500">Customer</dt><dd class="font-medium">{{ customer?.name }}</dd><dd class="text-xs text-slate-500">{{ customer?.phone || '' }}</dd></div>
        <div>
          <dt class="text-slate-500">Status</dt>
          <dd class="mt-0.5 flex flex-wrap gap-1.5"><StatusBadge :status="so.status" /><StatusBadge v-if="soPaymentStatus(so)" :status="soPaymentStatus(so)" /></dd>
        </div>
        <div v-if="features.ppn && so.status !== 'cancel'">
          <dt class="text-slate-500">Faktur Pajak</dt>
          <dd class="mt-0.5 flex flex-wrap items-center gap-1">
            <template v-if="can('invoice.edit')">
              <button class="btn-sm" :class="so.fakturStatus === 'sudah' ? 'btn-primary' : 'btn-secondary'" :disabled="!billing.terkirim" @click="tandaiFaktur('sudah')">Sudah</button>
              <button class="btn-sm" :class="so.fakturStatus !== 'sudah' ? 'btn-primary' : 'btn-secondary'" @click="tandaiFaktur('belum')">Belum</button>
            </template>
            <StatusBadge v-else :status="so.fakturStatus === 'sudah' ? 'sudah' : 'belum_faktur'" />
          </dd>
        </div>
        <div><dt class="text-slate-500">Catatan</dt><dd class="font-medium">{{ so.note || '-' }}</dd></div>
      </dl>
    </div>

    <!-- 1. Barang -->
    <div class="mt-6 card">
      <div class="border-b border-slate-200 px-5 py-4"><h2 class="text-sm font-semibold text-slate-800">1 · Barang yang dipesan</h2></div>
      <div class="table-wrap">
        <table class="tbl whitespace-nowrap">
          <thead><tr><th class="w-10">#</th><th>Barang</th><th class="text-right">Dipesan</th><th class="text-right">Terkirim</th><th class="text-right">Sisa</th><th>Tahap SJ</th><th class="text-right">Harga</th><th class="text-right">Subtotal</th></tr></thead>
          <tbody>
            <tr v-if="!so.lines.length"><td colspan="8" class="text-center text-slate-500">Belum ada barang — isi lewat Ubah SO</td></tr>
            <tr v-for="(l, idx) in so.lines" :key="l.id">
              <td class="text-slate-400">{{ idx + 1 }}</td>
              <td class="whitespace-normal font-medium text-slate-800">{{ l.description }}</td>
              <td class="text-right">{{ l.qty }} {{ l.unit }}</td>
              <td class="text-right">{{ l.qtyDelivered || 0 }}</td>
              <td class="text-right font-semibold" :class="lineRemaining(l) ? 'text-accent-700' : 'text-olive-700'">{{ lineRemaining(l) || '✔' }}</td>
              <td>{{ lineTahap(l) }}</td>
              <td class="text-right">{{ rupiah(l.unitPrice) }}</td>
              <td class="text-right">{{ rupiah(l.qty * l.unitPrice) }}</td>
            </tr>
          </tbody>
          <tfoot><tr><td colspan="7" class="text-right">Total{{ features.ppn ? ' (sebelum PPN)' : '' }}</td><td class="text-right">{{ rupiah(soTotal(so)) }}</td></tr></tfoot>
        </table>
      </div>
    </div>

    <!-- 2. Surat jalan -->
    <div class="mt-6 card">
      <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 class="text-sm font-semibold text-slate-800">2 · Pengiriman (Surat Jalan)</h2>
        </div>
        <button v-if="adaAksiKirim" class="btn-secondary btn-sm" @click="openSj">+ Kirim barang</button>
      </div>
      <div class="table-wrap">
        <table class="tbl whitespace-nowrap">
          <thead><tr><th>No. Surat Jalan</th><th>Tahap</th><th>Tanggal Kirim</th><th class="text-right">Nilai</th><th></th></tr></thead>
          <tbody>
            <tr v-for="sj in deliveries" :key="sj.id">
              <td><RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'delivery-note-detail', params: { id: sj.id } }">{{ sj.sjNo }}</RouterLink></td>
              <td>{{ tahapLabel(sj.batchNo) }}</td>
              <td>{{ tanggal(sj.deliveredAt) }}</td>
              <td class="text-right">{{ rupiah(deliveryNoteValue(sj)) }}</td>
              <td class="text-right">
                <div class="flex justify-end gap-1">
                  <RouterLink class="btn-secondary btn-sm" :to="{ name: 'delivery-note-detail', params: { id: sj.id }, query: { cetak: 1 } }">Cetak</RouterLink>
                  <button v-if="can('sj.manage')" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapusSj(sj)">Hapus</button>
                </div>
              </td>
            </tr>
            <tr v-if="!deliveries.length"><td colspan="5" class="py-8 text-center text-slate-400">Belum ada.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 3. Nota & pembayaran -->
    <div class="mt-6 card">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">3 · Nota & Pembayaran</h2>
      </div>
      <div class="table-wrap">
        <table class="tbl whitespace-nowrap">
          <thead><tr><th>No. Nota</th><th>Keterangan</th><th>Jatuh Tempo</th><th class="text-right">Total</th><th class="text-right">Sisa</th><th>Status</th><th></th></tr></thead>
          <tbody>
            <tr v-for="inv in invoices" :key="inv.id">
              <td><RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-invoice-detail', params: { id: inv.id } }">{{ inv.invoiceNo }}</RouterLink><span class="block text-xs text-slate-500">{{ tanggal(inv.invoiceDate) }}</span></td>
              <td class="text-slate-600">{{ inv.scheduleLabel || 'Dari surat jalan' }}</td>
              <td>{{ inv.paymentType === 'cash' ? 'Langsung' : tanggal(inv.dueDate) }}</td>
              <td class="text-right">{{ rupiah(inv.total) }}</td>
              <td class="text-right font-semibold">{{ salesInvoiceSummary(inv).outstanding > 0 ? rupiah(salesInvoiceSummary(inv).outstanding) : '—' }}</td>
              <td><StatusBadge :status="salesInvoiceSummary(inv).status" /></td>
              <td class="text-right">
                <div class="flex justify-end gap-1">
                  <button v-if="can('receivable.record') && salesInvoiceSummary(inv).outstanding > 0" class="btn-primary btn-sm" @click="terimaBayar(inv)">Terima Bayar</button>
                  <RouterLink class="btn-secondary btn-sm" :to="{ name: 'sales-invoice-detail', params: { id: inv.id }, query: { cetak: 1 } }">Cetak</RouterLink>
                  <button v-if="can('billing.manage') && salesInvoiceSummary(inv).outstanding > 0" class="btn-ghost btn-sm" @click="suratTagihan(inv)">Surat Tagihan</button>
                  <button v-if="can('invoice.edit')" class="btn-ghost btn-sm" @click="ubahInvoice(inv)">Ubah</button>
                  <button v-if="can('invoice.edit')" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapusInvoice(inv)">Hapus</button>
                </div>
              </td>
            </tr>
            <tr v-if="!invoices.length"><td colspan="7" class="py-8 text-center text-slate-400">Belum ada.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <SalesInvoiceFormModal v-model="invOpen" :so-id="so.id" :invoice-id="invEditingId" />
    <ReceivablePaymentModal v-model="payOpen" :invoice="payTarget" />
    <ReceivablePaymentModal v-model="soPayOpen" :so="so" />
    <BillingLetterFormModal v-model="suratOpen" :invoice="payTarget" />

    <AppModal v-model="bukaOpen" title="Buka kembali SO" size="lg">
      <div v-if="rincianBuka" class="space-y-4 text-sm">
        <p class="text-slate-700">
          Semua invoice SO ini akan <strong>dihapus</strong> supaya SO bisa diubah (misalnya harga).
          Surat jalan dan stok tidak berubah. Setelah diubah, invoice dibuat ulang dari surat jalan atau jadwal.
        </p>
        <div>
          <h3 class="font-semibold text-slate-800">Invoice yang dihapus ({{ rincianBuka.invoices.length }})</h3>
          <ul class="mt-1 list-disc pl-5 text-slate-600">
            <li v-for="i in rincianBuka.invoices" :key="i.invoiceNo">
              {{ i.invoiceNo }} &middot; {{ rupiah(i.total) }}
              <span v-if="i.fakturStatus === 'sudah'" class="font-semibold text-rust-700">&middot; faktur pajak sudah terbit{{ i.fakturNo ? ' (' + i.fakturNo + ')' : '' }}</span>
            </li>
          </ul>
        </div>
        <div v-if="rincianBuka.payments.length" class="rounded-md bg-rose-50 p-3 text-rose-800">
          <h3 class="font-semibold">Pembayaran yang ikut terhapus ({{ rincianBuka.payments.length }})</h3>
          <ul class="mt-1 list-disc pl-5">
            <li v-for="(p, idx) in rincianBuka.payments" :key="idx">
              {{ tanggal(p.paidAt) }} &middot; {{ rupiah(p.amount) }} &middot; {{ p.invoiceNo }}<template v-if="p.bukti"> &middot; ada bukti transfer</template>
            </li>
          </ul>
        </div>
        <p v-if="rincianBuka.letters.length" class="text-slate-600">
          Surat tagihan {{ rincianBuka.letters.join(', ') }} tetap disimpan sebagai riwayat; baris invoicenya ditandai dibatalkan.
        </p>
      </div>
      <template #footer>
        <button class="btn-secondary" @click="bukaOpen = false">Batal</button>
        <button class="btn-primary bg-rose-600 hover:bg-rose-700" @click="konfirmasiBukaKembali">Hapus invoice &amp; buka SO</button>
      </template>
    </AppModal>

    <AppModal v-model="sjOpen" title="Buat Surat Jalan" size="lg">
      <form id="sj-form" class="space-y-5" @submit.prevent="submitSj">
        <div>
          <label class="label">Tanggal Kirim</label>
          <input v-model="sjForm.deliveredAt" class="input sm:max-w-xs" type="date" />
        </div>
        <div>
          <label class="label">Penerima (Up.)</label>
          <input v-model.trim="sjForm.penerima" class="input sm:max-w-xs" placeholder="Bp Narto" />
        </div>

        <div class="table-wrap rounded-lg border border-slate-200">
          <table class="tbl">
            <thead><tr><th>Deskripsi</th><th class="text-right">Sisa</th><th class="w-32">Qty Kirim</th></tr></thead>
            <tbody>
              <tr v-for="l in sjForm.lines" :key="l.salesOrderLineId">
                <td class="font-medium text-slate-800">{{ l.description }}</td>
                <td class="text-right">{{ l.sisa }} {{ l.unit }}</td>
                <td><input v-model.number="l.qty" class="input" type="number" min="0" :max="l.sisa" step="1" /></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <label class="label">Catatan</label>
          <input v-model.trim="sjForm.note" class="input" />
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="sjOpen = false">Batal</button>
        <button class="btn-primary" type="submit" form="sj-form">Simpan Surat Jalan</button>
      </template>
    </AppModal>
  </div>
</template>
