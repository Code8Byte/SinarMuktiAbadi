<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { tahapLabel } from '@/services/numbering'
import { computed } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import { db, find } from '@/services/db'
import { customerOf, deliveryNoteValue, deleteDeliveryNote } from '@/services/sales'
import { rupiah, tanggal } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()

const rows = computed(() =>
  db.deliveryNotes.map((sj) => {
    const so = find('salesOrders', sj.salesOrderId)
    const invoiced = db.salesInvoices.some((inv) => (inv.deliveryNoteIds || []).includes(sj.id))
    return {
      ...sj,
      soNo: so?.soNo || '-',
      customerName: so ? customerOf(so)?.name : '-',
      nilai: deliveryNoteValue(sj),
      invoiced,
    }
  }),
)

const columns = [
  { key: 'sjNo', label: 'No. Surat Jalan' },
  { key: 'soNo', label: 'No. SO' },
  { key: 'customerName', label: 'Customer' },
  { key: 'batchNo', label: 'Tahap', raw: (r) => tahapLabel(r.batchNo) },
  { key: 'deliveredAt', label: 'Tanggal Kirim', raw: (r) => r.deliveredAt },
  { key: 'nilai', label: 'Nilai', align: 'right', raw: (r) => r.nilai },
  { key: 'invoiced', label: 'Invoice', raw: (r) => (r.invoiced ? 'Sudah' : 'Belum') },
  { key: 'aksi', label: '' },
]

async function hapus(row) {
  if (!(await konfirmasi(`Hapus surat jalan ${row.sjNo}?`))) return
  const res = deleteDeliveryNote(row.id)
  res.ok ? toast.success('Surat jalan dihapus.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Surat Jalan" subtitle="Daftar seluruh pengiriman, termasuk pengiriman bertahap per sales order.">
      <template #actions>
        <RouterLink class="btn-primary" :to="{ name: 'sales-orders' }">Pilih SO untuk Dikirim</RouterLink>
      </template>
    </PageHeader>

    <EmptyState v-if="!rows.length" title="Belum ada surat jalan" description="Surat jalan dibuat dari halaman detail sales order.">
      <RouterLink class="btn-primary" :to="{ name: 'sales-orders' }">Buka Sales Order</RouterLink>
    </EmptyState>

    <DataTable v-else :columns="columns" :rows="rows" search-placeholder="Cari surat jalan, SO, atau customer...">
      <template #cell-sjNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'delivery-note-detail', params: { id: row.id } }">{{ row.sjNo }}</RouterLink>
      </template>
      <template #cell-soNo="{ row }">
        <RouterLink class="text-slate-600 hover:underline" :to="{ name: 'sales-order-detail', params: { id: row.salesOrderId } }">{{ row.soNo }}</RouterLink>
      </template>
      <template #cell-batchNo="{ row }">{{ tahapLabel(row.batchNo) }}</template>
      <template #cell-deliveredAt="{ row }">{{ tanggal(row.deliveredAt) }}</template>
      <template #cell-nilai="{ row }">{{ rupiah(row.nilai) }}</template>
      <template #cell-invoiced="{ row }">
        <span class="rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset" :class="row.invoiced ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'">
          {{ row.invoiced ? 'Sudah diinvoice' : 'Belum diinvoice' }}
        </span>
      </template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end gap-1">
          <RouterLink class="btn-ghost btn-sm" :to="{ name: 'delivery-note-detail', params: { id: row.id } }">Cetak</RouterLink>
          <button v-if="!row.invoiced" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(row)">Hapus</button>
        </div>
      </template>
      <template #footer="{ rows: visible }">
        <tr><td colspan="5" class="text-right">Total nilai</td><td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.nilai, 0)) }}</td><td colspan="2"></td></tr>
      </template>
    </DataTable>
  </div>
</template>
