<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatCard from '@/shared/components/StatCard.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import ReceivablePaymentModal from './components/ReceivablePaymentModal.vue'
import BillingLetterFormModal from './components/BillingLetterFormModal.vue'
import { salesInvoiceRows } from '@/services/sales'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { usePermission } from '@/shared/composables/usePermission'

const { can } = usePermission()

const filter = ref('semua')

const all = computed(() => salesInvoiceRows())
const rows = computed(() => (filter.value === 'semua' ? all.value : all.value.filter((r) => r.status === filter.value)))

const jumlah = computed(() => ({
  semua: all.value.length,
  belum: all.value.filter((r) => r.status === 'belum').length,
  dp: all.value.filter((r) => r.status === 'dp').length,
  lunas: all.value.filter((r) => r.status === 'lunas').length,
}))

// Cara bayar: Cash atau Tempo n hari. Sengaja TIDAK ada "DP ke-n" — datanya tidak
// punya konsep DP; DP adalah status hasil hitungan dan sudah tampil di lencana status.
function caraBayar(r) {
  if (r.paymentType !== 'tempo' || !r.dueDate) return 'Cash'
  return 'Tempo ' + Math.round((new Date(r.dueDate) - new Date(r.invoiceDate)) / 86400000) + ' hari'
}

const columns = [
  { key: 'invoiceNo', label: 'No. Invoice' },
  { key: 'customerName', label: 'Customer' },
  { key: 'invoiceDate', label: 'Tanggal', raw: (r) => r.invoiceDate },
  { key: 'paymentType', label: 'Cara Bayar', raw: (r) => caraBayar(r) },
  { key: 'dueDate', label: 'Jatuh Tempo', raw: (r) => r.dueDate },
  { key: 'total', label: 'Total', align: 'right', raw: (r) => r.total },
  { key: 'paid', label: 'Dibayar', align: 'right', raw: (r) => r.paid },
  { key: 'outstanding', label: 'Sisa', align: 'right', raw: (r) => r.outstanding },
  { key: 'status', label: 'Status' },
  { key: 'aksi', label: '' },
]

const payOpen = ref(false)
const suratOpen = ref(false)
const target = ref(null)

function openPay(row) {
  target.value = row
  payOpen.value = true
}

function openSurat(row) {
  target.value = row
  suratOpen.value = true
}

function isOverdue(row) {
  return row.status !== 'lunas' && row.paymentType === 'tempo' && row.dueDate && row.dueDate < today()
}
</script>

<template>
  <div>
    <PageHeader title="Piutang Customer" subtitle="Semua cara bayar ada di sini: cash, tempo, dan yang baru bayar DP." />

    <div class="mb-6 grid gap-4 sm:grid-cols-3">
      <StatCard label="Total Piutang" :value="rupiah(all.reduce((a, r) => a + r.outstanding, 0))" tone="perhatian" />
      <StatCard label="Invoice Belum Lunas" :value="all.filter((r) => r.status !== 'lunas').length" tone="perhatian" :hint="'dari ' + all.length + ' invoice'" />
      <StatCard label="Lewat Jatuh Tempo" :value="all.filter(isOverdue).length" tone="masalah" />
    </div>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari invoice atau customer...">
      <template #toolbar>
        <select v-model="filter" class="input w-44">
          <option value="semua">Semua status ({{ jumlah.semua }})</option>
          <option value="belum">Belum Lunas ({{ jumlah.belum }})</option>
          <option value="dp">DP / Sebagian ({{ jumlah.dp }})</option>
          <option value="lunas">Lunas ({{ jumlah.lunas }})</option>
        </select>
      </template>
      <template #cell-invoiceNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-invoice-detail', params: { id: row.id } }">{{ row.invoiceNo }}</RouterLink>
      </template>
      <template #cell-invoiceDate="{ row }">{{ tanggal(row.invoiceDate) }}</template>
      <template #cell-paymentType="{ row }">{{ caraBayar(row) }}</template>
      <template #cell-dueDate="{ row }">
        <span :class="isOverdue(row) ? 'font-medium text-rose-600' : ''">{{ row.dueDate ? tanggal(row.dueDate) : '-' }}</span>
      </template>
      <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
      <template #cell-paid="{ row }">{{ rupiah(row.paid) }}</template>
      <template #cell-outstanding="{ row }">{{ rupiah(row.outstanding) }}</template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end gap-1">
          <RouterLink class="btn-ghost btn-sm" :to="{ name: 'sales-invoice-detail', params: { id: row.id } }">Buka</RouterLink>
          <button v-if="can('billing.manage')" class="btn-ghost btn-sm" :disabled="row.outstanding <= 0" @click="openSurat(row)">Surat Tagihan</button>
          <button v-if="can('receivable.record')" class="btn-secondary btn-sm" :disabled="row.outstanding <= 0" @click="openPay(row)">Terima Bayar</button>
        </div>
      </template>
      <template #footer="{ rows: visible }">
        <tr>
          <td colspan="5" class="text-right">Total</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.total, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.paid, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.outstanding, 0)) }}</td>
          <td colspan="2"></td>
        </tr>
      </template>
    </DataTable>

    <ReceivablePaymentModal v-model="payOpen" :invoice="target" />
    <BillingLetterFormModal v-model="suratOpen" :invoice="target" />

  </div>
</template>
