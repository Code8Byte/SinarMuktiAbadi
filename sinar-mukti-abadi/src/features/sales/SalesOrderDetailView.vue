<script setup>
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
  soBilling, salesInvoicesOfSo, uninvoicedDeliveryNotes, salesInvoiceSummary, setFakturStatus,
  soTerms, soPakaiJadwal, terbitkanJadwalTagihan,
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
// Parkinson's Law: field yang jarang dipakai disembunyikan supaya jalur umum
// tinggal dua hal (tanggal + qty) dan tugasnya cepat selesai.
const sjRincian = ref(false)
const sjForm = ref({ deliveredAt: today(), vehicle: '', note: '', lines: [] })

function openSj() {
  sjRincian.value = false
  sjForm.value = {
    deliveredAt: today(),
    vehicle: '',
    note: '',
    lines: so.value.lines.map((l) => ({ salesOrderLineId: l.id, description: l.description, unit: l.unit, sisa: lineRemaining(l), qty: lineRemaining(l) })),
  }
  sjOpen.value = true
}

function submitSj() {
  const res = createDeliveryNote({
    salesOrderId: so.value.id,
    deliveredAt: sjForm.value.deliveredAt,
    vehicle: sjForm.value.vehicle,
    note: sjForm.value.note,
    lines: sjForm.value.lines.map((l) => ({ salesOrderLineId: l.salesOrderLineId, qty: Number(l.qty || 0) })),
  })
  if (!res.ok) return toast.error(res.message)
  toast.success(`Surat jalan ${res.row.sjNo} dibuat.`)
  sjOpen.value = false
}

function hapusSj(sj) {
  if (!confirm(`Hapus surat jalan ${sj.sjNo}? Qty terkirim akan dikembalikan.`)) return
  const res = deleteDeliveryNote(sj.id)
  res.ok ? toast.success('Surat jalan dihapus.') : toast.error(res.message)
}

function batalkan() {
  if (!confirm(`Batalkan ${so.value.soNo}?`)) return
  const res = cancelSalesOrder(so.value.id)
  res.ok ? toast.success('Sales Order dibatalkan.') : toast.error(res.message)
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

function toggleFaktur(inv) {
  const next = inv.fakturStatus === 'sudah' ? 'belum' : 'sudah'
  const res = setFakturStatus(inv.id, next)
  res.ok ? toast.success(`Faktur pajak ${inv.invoiceNo}: ${next}.`) : toast.error(res.message)
}

function terimaBayar(inv) {
  payTarget.value = inv
  payOpen.value = true
}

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
  router.replace({ name: 'sales-order-detail', params: { id: route.params.id } })
})

const sisaTotal = computed(() => (so.value ? so.value.lines.reduce((a, l) => a + lineRemaining(l), 0) : 0))

// Baris "Langkah berikutnya" hanya memuat aksi tingkat SO. Terima Bayar dan Surat
// Tagihan milik satu invoice tertentu, jadi tetap di barisnya di tabel Invoice.
const adaAksiKirim = computed(() => can('sj.manage') && sisaTotal.value > 0)
const adaAksiInvoice = computed(() => can('invoice.create') && !pakaiJadwal.value && belumDiinvoice.value.length > 0)
const adaAksiJadwal = computed(() => can('invoice.create') && pakaiJadwal.value && !jadwalSudahTerbit.value)
</script>

<template>
  <div v-if="!so" class="card-pad text-center text-slate-500">Sales Order tidak ditemukan.</div>
  <div v-else>
    <PageHeader :title="'SO ' + so.soNo" :subtitle="customer?.name">
      <template #actions>
        <RouterLink class="btn-secondary" :to="{ name: 'sales-orders' }">Kembali</RouterLink>
        <RouterLink v-if="can('so.edit') && so.status === 'open' && !billing.invoiceCount" class="btn-secondary" :to="{ name: 'sales-order-edit', params: { id: so.id } }">Ubah</RouterLink>
        <button v-if="can('so.cancel') && so.status === 'open' && !deliveries.length" class="btn-secondary text-rose-600" @click="batalkan">Batalkan</button>
      </template>
    </PageHeader>

    <SoPipeline :so="so" />

    <div
      v-if="so.status !== 'cancel' && (adaAksiKirim || adaAksiInvoice || adaAksiJadwal)"
      class="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3"
    >
      <span class="text-sm font-semibold text-slate-700">Langkah berikutnya:</span>
      <button v-if="adaAksiKirim" class="btn-secondary btn-sm" @click="openSj">Kirim sisa barang ({{ sisaTotal }})</button>
      <button v-if="adaAksiInvoice" class="btn-primary btn-sm" @click="buatInvoice">Invoice {{ belumDiinvoice.length }} surat jalan</button>
      <button v-if="adaAksiJadwal" class="btn-primary btn-sm" @click="terbitkanJadwal">Terbitkan tagihan {{ terms.label }}</button>
      <button
        v-if="can('receivable.record') && billing.sisa > 0 && invoices.length > 1"
        class="btn-secondary btn-sm"
        @click="soPayOpen = true"
      >Terima pembayaran (bisa lunasi beberapa cicilan)</button>
    </div>

    <div class="mt-6 grid gap-6 lg:grid-cols-3">
      <div class="card-pad lg:col-span-2">
        <h2 class="mb-4 text-sm font-semibold text-slate-800">Informasi Order</h2>
        <dl class="grid gap-4 text-sm sm:grid-cols-2">
          <div><dt class="text-slate-500">Customer</dt><dd class="font-medium">{{ customer?.name }}</dd></div>
          <div><dt class="text-slate-500">Telepon</dt><dd class="font-medium">{{ customer?.phone || '-' }}</dd></div>
          <div><dt class="text-slate-500">Tanggal Order</dt><dd class="font-medium">{{ tanggal(so.orderDate) }}</dd></div>
          <div><dt class="text-slate-500">No. PO</dt><dd class="font-medium">{{ so.poNo || '-' }}</dd></div>
          <div><dt class="text-slate-500">Status</dt><dd><StatusBadge :status="so.status" /></dd></div>
          <div>
            <dt class="text-slate-500">Kesepakatan Bayar</dt>
            <dd class="font-medium">
              {{ terms.label }}
              <template v-if="terms.kind === 'dp'"> &middot; DP {{ rupiah(terms.dpAmount) }}</template>
              <template v-if="terms.kind !== 'full'">
                &middot; {{ terms.cicilanCount > 1 ? terms.cicilanCount + 'x cicilan' : 'sekali bayar' }}
                tiap {{ terms.tempoDays }} hari
              </template>
            </dd>
          </div>
          <div class="sm:col-span-2"><dt class="text-slate-500">Catatan</dt><dd class="font-medium">{{ so.note || '-' }}</dd></div>
        </dl>
      </div>
      <div class="card-pad">
        <h2 class="mb-4 text-sm font-semibold text-slate-800">Ringkasan</h2>
        <div class="space-y-2 text-sm">
          <div class="flex justify-between"><span class="text-slate-500">Nilai order</span><span class="font-semibold">{{ rupiah(soTotal(so)) }}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Jumlah baris</span><span>{{ so.lines.length }}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Surat jalan</span><span>{{ deliveries.length }}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Sisa belum kirim</span><span :class="sisaTotal ? 'font-semibold text-amber-600' : 'text-emerald-600'">{{ sisaTotal }}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Sudah ditagih</span><span>{{ rupiah(billing.ditagih) }} ({{ billing.invoiceCount }} invoice)</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Sisa tagihan</span><span :class="billing.sisa ? 'font-semibold text-rose-600' : 'text-emerald-600'">{{ rupiah(billing.sisa) }}</span></div>
        </div>

      </div>
    </div>

    <div class="mt-6 card">
      <div class="border-b border-slate-200 px-5 py-4"><h2 class="text-sm font-semibold text-slate-800">Baris Sales Order</h2></div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th class="w-10">#</th><th>Deskripsi</th><th class="text-right">Qty Order</th><th class="text-right">Terkirim</th><th class="text-right">Sisa</th><th>SJ Bertahap</th><th class="text-right">Harga</th><th class="text-right">Subtotal</th></tr></thead>
          <tbody>
            <tr v-for="(l, idx) in so.lines" :key="l.id">
              <td class="text-slate-400">{{ idx + 1 }}</td>
              <td class="font-medium text-slate-800">{{ l.description }}</td>
              <td class="text-right">{{ l.qty }} {{ l.unit }}</td>
              <td class="text-right">{{ l.qtyDelivered || 0 }}</td>
              <td class="text-right" :class="lineRemaining(l) ? 'text-amber-600' : 'text-emerald-600'">{{ lineRemaining(l) }}</td>
              <td>{{ lineTahap(l) }}</td>
              <td class="text-right">{{ rupiah(l.unitPrice) }}</td>
              <td class="text-right">{{ rupiah(l.qty * l.unitPrice) }}</td>
            </tr>
          </tbody>
          <tfoot><tr><td colspan="7" class="text-right">Total</td><td class="text-right">{{ rupiah(soTotal(so)) }}</td></tr></tfoot>
        </table>
      </div>
    </div>

    <div class="mt-6 card">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">Surat Jalan (Pengiriman Bertahap)</h2>
        <p class="text-xs text-slate-500">Satu SO bisa dikirim beberapa kali. Tahap A, B, C bertambah otomatis.</p>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>No. Surat Jalan</th><th>Tahap</th><th>Tanggal Kirim</th><th>Kendaraan</th><th class="text-right">Nilai</th><th></th></tr></thead>
          <tbody>
            <tr v-for="sj in deliveries" :key="sj.id">
              <td><RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'delivery-note-detail', params: { id: sj.id } }">{{ sj.sjNo }}</RouterLink></td>
              <td>{{ tahapLabel(sj.batchNo) }}</td>
              <td>{{ tanggal(sj.deliveredAt) }}</td>
              <td class="text-slate-500">{{ sj.vehicle || '-' }}</td>
              <td class="text-right">{{ rupiah(deliveryNoteValue(sj)) }}</td>
              <td class="text-right">
                <div class="flex justify-end gap-1">
                  <RouterLink class="btn-secondary btn-sm" :to="{ name: 'delivery-note-detail', params: { id: sj.id }, query: { cetak: 1 } }">Cetak</RouterLink>
                  <RouterLink class="btn-ghost btn-sm" :to="{ name: 'delivery-note-detail', params: { id: sj.id } }">Buka</RouterLink>
                  <button v-if="can('sj.manage')" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapusSj(sj)">Hapus</button>
                </div>
              </td>
            </tr>
            <tr v-if="!deliveries.length"><td colspan="6" class="py-10 text-center text-slate-400">Belum ada pengiriman.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="mt-6 card">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">Invoice</h2>
        <p class="text-xs text-slate-500">Nomor invoice memakai nomor SO ini.</p>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>No. Invoice</th><th>Keterangan</th><th>Tanggal</th><th>Jatuh Tempo</th><th class="text-right">Total</th><th class="text-right">Sisa</th><th>Status</th><th v-if="features.ppn">Faktur</th><th></th></tr></thead>
          <tbody>
            <tr v-for="inv in invoices" :key="inv.id">
              <td><RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-invoice-detail', params: { id: inv.id } }">{{ inv.invoiceNo }}</RouterLink></td>
              <td class="text-slate-600">{{ inv.scheduleLabel || 'Dari surat jalan' }}</td>
              <td>{{ tanggal(inv.invoiceDate) }}</td>
              <td>{{ inv.paymentType === 'cash' ? 'Full Payment' : tanggal(inv.dueDate) }}</td>
              <td class="text-right">{{ rupiah(inv.total) }}</td>
              <td class="text-right">{{ rupiah(salesInvoiceSummary(inv).outstanding) }}</td>
              <td><StatusBadge :status="salesInvoiceSummary(inv).status" /></td>
              <td v-if="features.ppn">
                <button
                  v-if="can('invoice.edit')"
                  class="btn-ghost btn-sm !px-1.5"
                  :title="'Klik untuk menandai ' + (inv.fakturStatus === 'sudah' ? 'belum' : 'sudah') + ' faktur'"
                  @click="toggleFaktur(inv)"
                >
                  <StatusBadge :status="inv.fakturStatus === 'belum' ? 'belum_faktur' : inv.fakturStatus" />
                </button>
                <StatusBadge v-else :status="inv.fakturStatus === 'belum' ? 'belum_faktur' : inv.fakturStatus" />
              </td>
              <td class="text-right">
                <div class="flex justify-end gap-1">
                  <RouterLink class="btn-secondary btn-sm" :to="{ name: 'sales-invoice-detail', params: { id: inv.id }, query: { cetak: 1 } }">Cetak</RouterLink>
                  <RouterLink class="btn-ghost btn-sm" :to="{ name: 'sales-invoice-detail', params: { id: inv.id } }">Buka</RouterLink>
                  <button
                    v-if="can('billing.manage')"
                    class="btn-ghost btn-sm"
                    :disabled="salesInvoiceSummary(inv).outstanding <= 0"
                    @click="suratTagihan(inv)"
                  >Surat Tagihan</button>
                  <button
                    v-if="can('receivable.record')"
                    class="btn-secondary btn-sm"
                    :disabled="salesInvoiceSummary(inv).outstanding <= 0"
                    @click="terimaBayar(inv)"
                  >Terima Bayar</button>
                  <button v-if="can('invoice.edit')" class="btn-ghost btn-sm" @click="ubahInvoice(inv)">Ubah</button>
                </div>
              </td>
            </tr>
            <tr v-if="!invoices.length"><td :colspan="features.ppn ? 9 : 8" class="py-10 text-center text-slate-400">Belum ada invoice untuk SO ini.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <SalesInvoiceFormModal v-model="invOpen" :so-id="so.id" :invoice-id="invEditingId" />
    <ReceivablePaymentModal v-model="payOpen" :invoice="payTarget" />
    <ReceivablePaymentModal v-model="soPayOpen" :so="so" />
    <BillingLetterFormModal v-model="suratOpen" :invoice="payTarget" />

    <AppModal v-model="sjOpen" title="Buat Surat Jalan" size="lg">
      <form id="sj-form" class="space-y-5" @submit.prevent="submitSj">
        <div>
          <label class="label">Tanggal Kirim</label>
          <input v-model="sjForm.deliveredAt" class="input sm:max-w-xs" type="date" />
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

        <button type="button" class="btn-ghost btn-sm -ml-2" @click="sjRincian = !sjRincian">
          {{ sjRincian ? '− Sembunyikan rincian lain' : '+ Rincian lain (kendaraan, catatan)' }}
        </button>
        <div v-if="sjRincian" class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label">Nomor Kendaraan</label>
            <input v-model.trim="sjForm.vehicle" class="input" />
          </div>
          <div>
            <label class="label">Catatan</label>
            <input v-model.trim="sjForm.note" class="input" />
          </div>
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="sjOpen = false">Batal</button>
        <button class="btn-primary" type="submit" form="sj-form">Simpan Surat Jalan</button>
      </template>
    </AppModal>
  </div>
</template>
