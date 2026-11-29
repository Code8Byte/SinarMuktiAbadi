<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatCard from '@/shared/components/StatCard.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import ReportFilters from './ReportFilters.vue'
import { useDateRange } from './useDateRange'
import { db } from '@/services/db'
import { purchaseInvoiceRows } from '@/services/purchasing'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { unduhExcel, sheetDariKolom } from '@/shared/utils/excel'

const { from, to, inRange } = useDateRange()
const status = ref('belum')
const supplierId = ref('semua')

const rows = computed(() =>
  purchaseInvoiceRows()
    .filter((r) => inRange(r.invoiceDate))
    .filter((r) => status.value === 'semua' || r.status === status.value)
    .filter((r) => supplierId.value === 'semua' || r.supplierId === Number(supplierId.value))
    .map((r) => ({ ...r, overdue: r.status !== 'lunas' && r.paymentType === 'tempo' && r.dueDate && r.dueDate < today() })),
)

const columns = [
  { key: 'supplierName', label: 'Supplier' },
  { key: 'invoiceNo', label: 'No. Invoice' },
  { key: 'invoiceDate', label: 'Tanggal', raw: (r) => r.invoiceDate },
  { key: 'dueDate', label: 'Jatuh Tempo', raw: (r) => r.dueDate },
  { key: 'total', label: 'Total', align: 'right', raw: (r) => r.total },
  { key: 'paid', label: 'Dibayar', align: 'right', raw: (r) => r.paid },
  { key: 'outstanding', label: 'Sisa Hutang', align: 'right', raw: (r) => r.outstanding },
  { key: 'status', label: 'Status' },
]

const perSupplier = computed(() => {
  const map = new Map()
  rows.value.forEach((r) => {
    const prev = map.get(r.supplierName) || 0
    map.set(r.supplierName, prev + r.outstanding)
  })
  return [...map.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
})
const unduh = () => unduhExcel(`rekap-hutang${[from.value, to.value].filter(Boolean).map((d) => "_" + d).join("")}.xlsx`, [sheetDariKolom('HUTANG', columns, rows.value)])
</script>

<template>
  <div>
    <PageHeader title="Rekap Hutang" subtitle="Hutang ke supplier, dikelompokkan dan difilter.">
      <template #actions>
        <button class="btn-primary" :disabled="!rows.length" @click="unduh">Unduh Excel</button>
      </template>
    </PageHeader>

    <ReportFilters v-model:from="from" v-model:to="to">
      <div>
        <label class="label">Supplier</label>
        <select v-model="supplierId" class="input w-56">
          <option value="semua">Semua supplier</option>
          <option v-for="s in db.suppliers" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </div>
      <div>
        <label class="label">Status</label>
        <select v-model="status" class="input w-40">
          <option value="semua">Semua</option>
          <option value="belum">Belum Lunas</option>
          <option value="dp">DP / Sebagian</option>
          <option value="lunas">Lunas</option>
        </select>
      </div>
    </ReportFilters>

    <div class="mb-6 grid gap-4 sm:grid-cols-3">
      <StatCard label="Jumlah Invoice" :value="rows.length" />
      <StatCard label="Total Hutang" :value="rupiah(rows.reduce((a, r) => a + r.outstanding, 0))" tone="perhatian" />
      <StatCard label="Lewat Jatuh Tempo" :value="rows.filter((r) => r.overdue).length" tone="masalah" />
    </div>

    <div v-if="perSupplier.length" class="mb-6 card-pad">
      <h2 class="mb-3 text-sm font-semibold text-slate-800">Hutang per Supplier</h2>
      <div class="space-y-2">
        <div v-for="[name, value] in perSupplier" :key="name" class="flex items-center gap-3 text-sm">
          <span class="w-48 shrink-0 truncate text-slate-600">{{ name }}</span>
          <div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div class="h-full rounded-full bg-rose-400" :style="{ width: (value / perSupplier[0][1]) * 100 + '%' }" />
          </div>
          <span class="w-36 text-right font-medium">{{ rupiah(value) }}</span>
        </div>
      </div>
    </div>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari supplier atau invoice..." :page-size="15">
      <template #cell-invoiceNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'purchase-invoice-detail', params: { id: row.id } }">{{ row.invoiceNo }}</RouterLink>
      </template>
      <template #cell-invoiceDate="{ row }">{{ tanggal(row.invoiceDate) }}</template>
      <template #cell-dueDate="{ row }">
        <span :class="row.overdue ? 'font-medium text-rose-600' : ''">{{ row.dueDate ? tanggal(row.dueDate) : '-' }}</span>
      </template>
      <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
      <template #cell-paid="{ row }">{{ rupiah(row.paid) }}</template>
      <template #cell-outstanding="{ row }">{{ rupiah(row.outstanding) }}</template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #footer="{ rows: visible }">
        <tr>
          <td colspan="4" class="text-right">Total</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.total, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.paid, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.outstanding, 0)) }}</td>
          <td></td>
        </tr>
      </template>
    </DataTable>
  </div>
</template>
