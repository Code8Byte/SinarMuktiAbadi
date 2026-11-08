<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatCard from '@/shared/components/StatCard.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { purchaseInvoiceRows, recordPurchasePayment } from '@/services/purchasing'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()
const filter = ref('belum')

const all = computed(() => purchaseInvoiceRows())
const rows = computed(() => (filter.value === 'semua' ? all.value : all.value.filter((r) => r.status === filter.value)))

const columns = [
  { key: 'invoiceNo', label: 'No. Invoice' },
  { key: 'supplierName', label: 'Supplier' },
  { key: 'invoiceDate', label: 'Tanggal', raw: (r) => r.invoiceDate },
  { key: 'paymentType', label: 'Pembayaran' },
  { key: 'dueDate', label: 'Jatuh Tempo', raw: (r) => r.dueDate },
  { key: 'total', label: 'Total', align: 'right', raw: (r) => r.total },
  { key: 'paid', label: 'Dibayar', align: 'right', raw: (r) => r.paid },
  { key: 'outstanding', label: 'Sisa', align: 'right', raw: (r) => r.outstanding },
  { key: 'status', label: 'Status' },
  { key: 'aksi', label: '' },
]

const payOpen = ref(false)
const target = ref(null)
const payForm = ref({ paidAt: today(), amount: 0, method: 'transfer', note: '' })

function openPay(row) {
  target.value = row
  payForm.value = { paidAt: today(), amount: row.outstanding, method: 'transfer', note: '' }
  payOpen.value = true
}

function submitPay() {
  const res = recordPurchasePayment({ ...payForm.value, purchaseInvoiceId: target.value.id, amount: Number(payForm.value.amount) })
  if (!res.ok) return toast.error(res.message)
  toast.success('Pembayaran hutang dicatat.')
  payOpen.value = false
}

function isOverdue(row) {
  return row.status !== 'lunas' && row.paymentType === 'tempo' && row.dueDate && row.dueDate < today()
}
</script>

<template>
  <div>
    <PageHeader title="Hutang Supplier" subtitle="Status dihitung otomatis dari total pembayaran yang tercatat." />

    <div class="mb-6 grid gap-4 sm:grid-cols-3">
      <StatCard label="Total Hutang" :value="rupiah(all.reduce((a, r) => a + r.outstanding, 0))" tone="perhatian" />
      <StatCard label="Invoice Belum Lunas" :value="all.filter((r) => r.status !== 'lunas').length" tone="perhatian" />
      <StatCard label="Lewat Jatuh Tempo" :value="all.filter(isOverdue).length" tone="masalah" />
    </div>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari invoice atau supplier...">
      <template #toolbar>
        <select v-model="filter" class="input w-44">
          <option value="semua">Semua status</option>
          <option value="belum">Belum Lunas</option>
          <option value="dp">DP / Sebagian</option>
          <option value="lunas">Lunas</option>
        </select>
      </template>
      <template #cell-invoiceNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'purchase-invoice-detail', params: { id: row.id } }">{{ row.invoiceNo }}</RouterLink>
      </template>
      <template #cell-invoiceDate="{ row }">{{ tanggal(row.invoiceDate) }}</template>
      <template #cell-paymentType="{ row }"><StatusBadge :status="row.paymentType" /></template>
      <template #cell-dueDate="{ row }">
        <span :class="isOverdue(row) ? 'font-medium text-rose-600' : ''">{{ row.dueDate ? tanggal(row.dueDate) : '-' }}</span>
      </template>
      <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
      <template #cell-paid="{ row }">{{ rupiah(row.paid) }}</template>
      <template #cell-outstanding="{ row }">{{ rupiah(row.outstanding) }}</template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end">
          <button class="btn-secondary btn-sm" :disabled="row.outstanding <= 0" @click="openPay(row)">Bayar</button>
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

    <AppModal v-model="payOpen" :title="'Bayar ' + (target?.invoiceNo || '')" size="sm">
      <form id="payable-form" class="space-y-4" @submit.prevent="submitPay">
        <div>
          <label class="label">Tanggal Bayar</label>
          <input v-model="payForm.paidAt" class="input" type="date" />
        </div>
        <div>
          <label class="label">Jumlah (sisa {{ rupiah(target?.outstanding || 0) }})</label>
          <input v-model.number="payForm.amount" class="input" type="number" min="0" step="1" />
        </div>
        <div>
          <label class="label">Metode</label>
          <select v-model="payForm.method" class="input">
            <option value="transfer">Transfer</option>
            <option value="cash">Cash</option>
            <option value="giro">Giro</option>
          </select>
        </div>
        <div>
          <label class="label">Catatan</label>
          <input v-model.trim="payForm.note" class="input" />
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="payOpen = false">Batal</button>
        <button class="btn-primary" type="submit" form="payable-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
