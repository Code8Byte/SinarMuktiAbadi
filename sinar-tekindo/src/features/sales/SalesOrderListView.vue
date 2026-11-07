<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import { db } from '@/services/db'
import { customerOf, soTotal, soProgress, cancelSalesOrder, canCreateSo, deliveryNotesOfSo } from '@/services/sales'
import { rupiah, tanggal } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'

const toast = useToast()
const { can } = usePermission()
const filter = ref('semua')

const gate = computed(() => canCreateSo())

const all = computed(() =>
  db.salesOrders.map((so) => ({
    ...so,
    customerName: customerOf(so)?.name || '-',
    nilai: soTotal(so),
    progress: soProgress(so).percent,
    sjCount: deliveryNotesOfSo(so.id).length,
  })),
)

const rows = computed(() => (filter.value === 'semua' ? all.value : all.value.filter((r) => r.status === filter.value)))

const columns = [
  { key: 'soNo', label: 'No. SO' },
  { key: 'customerName', label: 'Customer' },
  { key: 'orderDate', label: 'Tanggal', raw: (r) => r.orderDate },
  { key: 'nilai', label: 'Nilai', align: 'right', raw: (r) => r.nilai },
  { key: 'sjCount', label: 'Surat Jalan', align: 'right' },
  { key: 'progress', label: 'Progres Kirim' },
  { key: 'status', label: 'Status' },
  { key: 'aksi', label: '' },
]

function batalkan(row) {
  if (!confirm(`Batalkan ${row.soNo}?`)) return
  const res = cancelSalesOrder(row.id)
  res.ok ? toast.success('Sales Order dibatalkan.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Sales Order" subtitle="Buka satu SO untuk buat surat jalan, invoice, dan terima pembayaran di satu halaman. Status Close hanya setelah invoice dibayar lunas.">
      <template #actions>
        <RouterLink v-if="can('so.create')" class="btn-primary" :to="{ name: 'sales-order-create' }">Buat Sales Order</RouterLink>
      </template>
    </PageHeader>

    <div v-if="!gate.ok" class="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
      {{ gate.message }}
      <RouterLink class="ml-1 font-semibold underline" :to="{ name: 'item-entry' }">Buka Input Barang</RouterLink>
    </div>

    <EmptyState v-if="!db.salesOrders.length" title="Belum ada sales order" description="Sales order dibuat dari permintaan customer.">
      <RouterLink v-if="can('so.create') && gate.ok" class="btn-primary" :to="{ name: 'sales-order-create' }">Buat Sales Order</RouterLink>
    </EmptyState>

    <DataTable v-else :columns="columns" :rows="rows" search-placeholder="Cari nomor SO atau customer...">
      <template #toolbar>
        <select v-model="filter" class="input w-40">
          <option value="semua">Semua status</option>
          <option value="open">Open</option>
          <option value="close">Close</option>
          <option value="cancel">Cancel</option>
        </select>
      </template>
      <template #cell-soNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-order-detail', params: { id: row.id } }">{{ row.soNo }}</RouterLink>
      </template>
      <template #cell-orderDate="{ row }">{{ tanggal(row.orderDate) }}</template>
      <template #cell-nilai="{ row }">{{ rupiah(row.nilai) }}</template>
      <template #cell-progress="{ row }">
        <div class="flex items-center gap-2">
          <div class="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
            <div class="h-full rounded-full bg-brand-500" :style="{ width: row.progress + '%' }" />
          </div>
          <span class="text-xs text-slate-500">{{ row.progress }}%</span>
        </div>
      </template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end gap-1">
          <RouterLink class="btn-secondary btn-sm" :to="{ name: 'sales-order-detail', params: { id: row.id } }">Buka</RouterLink>
          <RouterLink v-if="can('so.edit') && row.status === 'open'" class="btn-ghost btn-sm" :to="{ name: 'sales-order-edit', params: { id: row.id } }">Ubah</RouterLink>
          <button v-if="can('so.cancel') && row.status === 'open'" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="batalkan(row)">Batalkan</button>
        </div>
      </template>
      <template #footer="{ rows: visible }">
        <tr><td colspan="3" class="text-right">Total nilai</td><td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.nilai, 0)) }}</td><td colspan="4"></td></tr>
      </template>
    </DataTable>
  </div>
</template>
