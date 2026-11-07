<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import SalesInvoiceFormModal from './components/SalesInvoiceFormModal.vue'
import ReceivablePaymentModal from './components/ReceivablePaymentModal.vue'
import { db } from '@/services/db'
import { salesInvoiceRows, deleteSalesInvoice, uninvoicedDeliveryNotes, setFakturStatus } from '@/services/sales'
import { rupiah, tanggal } from '@/shared/utils/format'
import { features } from '@/config/company'
import { useToast } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'

const toast = useToast()
const { can } = usePermission()
const filter = ref('semua')

const all = computed(() => salesInvoiceRows())
const rows = computed(() => (filter.value === 'semua' ? all.value : all.value.filter((r) => r.status === filter.value)))

const FAKTUR_LABEL = { sudah: 'Sudah Faktur', belum: 'Belum Faktur', tanpa: 'Tanpa Faktur' }

const columns = [
  { key: 'invoiceNo', label: 'No. Invoice' },
  { key: 'customerName', label: 'Customer' },
  { key: 'soNo', label: 'No. SO' },
  { key: 'invoiceDate', label: 'Tanggal', raw: (r) => r.invoiceDate },
  { key: 'fakturStatus', label: 'Faktur', raw: (r) => FAKTUR_LABEL[r.fakturStatus] },
  { key: 'paymentType', label: 'Pembayaran' },
  { key: 'dueDate', label: 'Jatuh Tempo', raw: (r) => r.dueDate },
  { key: 'total', label: 'Total', align: 'right', raw: (r) => r.total },
  { key: 'outstanding', label: 'Sisa', align: 'right', raw: (r) => r.outstanding },
  { key: 'status', label: 'Status' },
  { key: 'aksi', label: '' },
]

const soWithPendingSj = computed(() => db.salesOrders.filter((so) => uninvoicedDeliveryNotes(so.id).length))

const formOpen = ref(false)
const editingId = ref(null)

function create() {
  editingId.value = null
  formOpen.value = true
}

function edit(row) {
  editingId.value = row.id
  formOpen.value = true
}

const payOpen = ref(false)
const payTarget = ref(null)

function openPay(row) {
  payTarget.value = row
  payOpen.value = true
}

// Faktur pajak jalannya sendiri, tidak terikat pembayaran: tetap bisa diubah
// walau invoicenya sudah lunas.
function toggleFaktur(row) {
  const next = row.fakturStatus === 'sudah' ? 'belum' : 'sudah'
  const res = setFakturStatus(row.id, next)
  res.ok ? toast.success(`Faktur pajak ${row.invoiceNo}: ${next}.`) : toast.error(res.message)
}

function hapus(row) {
  if (!confirm(`Hapus invoice ${row.invoiceNo}?`)) return
  const res = deleteSalesInvoice(row.id)
  res.ok ? toast.success('Invoice dihapus.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Invoice Penjualan" subtitle="Invoice dibuat dari surat jalan yang sudah terkirim. Nomor invoice mengikuti nomor SO.">
      <template #actions>
        <button v-if="can('invoice.create')" class="btn-primary" :disabled="!soWithPendingSj.length" @click="create">Buat Invoice</button>
      </template>
    </PageHeader>

    <div v-if="can('invoice.create') && !soWithPendingSj.length && !all.length" class="mb-6">
      <EmptyState title="Belum ada invoice" description="Invoice baru bisa dibuat setelah ada surat jalan yang belum diinvoice.">
        <RouterLink class="btn-primary" :to="{ name: 'sales-orders' }">Buka Sales Order</RouterLink>
      </EmptyState>
    </div>

    <DataTable v-else :columns="columns" :rows="rows" search-placeholder="Cari invoice, customer, atau SO...">
      <template #toolbar>
        <select v-model="filter" class="input w-44">
          <option value="semua">Semua status</option>
          <option value="belum">Belum Lunas</option>
          <option value="dp">DP / Sebagian</option>
          <option value="lunas">Lunas</option>
        </select>
      </template>
      <template #cell-invoiceNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-invoice-detail', params: { id: row.id } }">{{ row.invoiceNo }}</RouterLink>
      </template>
      <template #cell-invoiceDate="{ row }">{{ tanggal(row.invoiceDate) }}</template>
      <template #cell-fakturStatus="{ row }">
        <button
          v-if="features.ppn && can('invoice.edit')"
          class="btn-ghost btn-sm !px-1.5"
          :title="'Klik untuk menandai ' + (row.fakturStatus === 'sudah' ? 'belum' : 'sudah') + ' faktur'"
          @click="toggleFaktur(row)"
        >
          <StatusBadge :status="row.fakturStatus === 'belum' ? 'belum_faktur' : row.fakturStatus" />
        </button>
        <StatusBadge v-else :status="row.fakturStatus === 'belum' ? 'belum_faktur' : row.fakturStatus" />
      </template>
      <template #cell-paymentType="{ row }"><StatusBadge :status="row.paymentType" /></template>
      <template #cell-dueDate="{ row }">{{ row.dueDate ? tanggal(row.dueDate) : '-' }}</template>
      <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
      <template #cell-outstanding="{ row }">{{ rupiah(row.outstanding) }}</template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end gap-1">
          <RouterLink class="btn-ghost btn-sm" :to="{ name: 'sales-invoice-detail', params: { id: row.id } }">Buka</RouterLink>
          <button v-if="can('receivable.record')" class="btn-secondary btn-sm" :disabled="row.outstanding <= 0" @click="openPay(row)">Terima Bayar</button>
          <button v-if="can('invoice.edit')" class="btn-ghost btn-sm" @click="edit(row)">Ubah</button>
          <button v-if="can('invoice.edit')" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(row)">Hapus</button>
        </div>
      </template>
      <template #footer="{ rows: visible }">
        <tr>
          <td colspan="7" class="text-right">Total</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.total, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.outstanding, 0)) }}</td>
          <td colspan="2"></td>
        </tr>
      </template>
    </DataTable>

    <SalesInvoiceFormModal v-model="formOpen" :invoice-id="editingId" />
    <ReceivablePaymentModal v-model="payOpen" :invoice="payTarget" />
  </div>
</template>
