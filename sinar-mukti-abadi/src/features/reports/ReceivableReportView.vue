<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatCard from '@/shared/components/StatCard.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import ReportFilters from './ReportFilters.vue'
import { useDateRange } from './useDateRange'
import { db } from '@/services/db'
import { receivablePaymentsOf, salesInvoiceRows } from '@/services/sales'
import { shortNumber } from '@/services/numbering'
import { bulan, rupiah, tanggal, today } from '@/shared/utils/format'
import { unduhExcel, sheetDariKolom } from '@/shared/utils/excel'

const { from, to, inRange } = useDateRange()
const status = ref('semua')

function tempoLabel(r) {
  if (r.paymentType !== 'tempo' || !r.dueDate) return 'Cash'
  return Math.round((new Date(r.dueDate) - new Date(r.invoiceDate)) / 86400000) + ' Hari'
}

function withPiutangColumns(r) {
  const [dp1, dp2] = [...receivablePaymentsOf(r.id)].sort((a, b) => String(a.paidAt).localeCompare(String(b.paidAt)))
  return {
    ...r,
    noFaktur: r.fakturNo || shortNumber(r.invoiceNo),
    tahun: String(r.invoiceDate).slice(0, 4),
    bulanFaktur: bulan(r.invoiceDate),
    tempo: tempoLabel(r),
    dp1: dp1?.amount ?? null,
    dp1Date: dp1?.paidAt || '',
    dp2: dp2?.amount ?? null,
    dp2Date: dp2?.paidAt || '',
    overdue: r.status !== 'lunas' && r.paymentType === 'tempo' && r.dueDate && r.dueDate < today(),
  }
}
const customerId = ref('semua')

const rows = computed(() =>
  salesInvoiceRows()
    .filter((r) => inRange(r.invoiceDate))
    .filter((r) => status.value === 'semua' || r.status === status.value)
    .filter((r) => customerId.value === 'semua' || r.customerId === Number(customerId.value))
    .map(withPiutangColumns),
)

const columns = [
  { key: 'customerName', label: 'Customer' },
  { key: 'soNo', label: 'No. SO' },
  { key: 'soDate', label: 'Tgl. SO', raw: (r) => r.soDate, format: (v) => tanggal(v) },
  { key: 'noFaktur', label: 'No. Faktur' },
  { key: 'invoiceDate', label: 'Tgl. Faktur', raw: (r) => r.invoiceDate },
  { key: 'tahun', label: 'Tahun' },
  { key: 'bulanFaktur', label: 'Bulan' },
  { key: 'tempo', label: 'Tempo' },
  { key: 'dueDate', label: 'Tanggal JT', raw: (r) => r.dueDate },
  { key: 'total', label: 'Nominal', align: 'right', raw: (r) => r.total },
  { key: 'paid', label: 'Dibayar', align: 'right', raw: (r) => r.paid },
  { key: 'dp1', label: 'DP-1', align: 'right', raw: (r) => r.dp1, format: (v) => (v == null ? '-' : rupiah(v)) },
  { key: 'dp1Date', label: 'Tgl DP-1', raw: (r) => r.dp1Date, format: (v) => (v ? tanggal(v) : '-') },
  { key: 'dp2', label: 'DP-2', align: 'right', raw: (r) => r.dp2, format: (v) => (v == null ? '-' : rupiah(v)) },
  { key: 'dp2Date', label: 'Tgl DP-2', raw: (r) => r.dp2Date, format: (v) => (v ? tanggal(v) : '-') },
  { key: 'outstanding', label: 'Sisa Piutang', align: 'right', raw: (r) => r.outstanding },
  { key: 'status', label: 'Status' },
]

const perCustomer = computed(() => {
  const map = new Map()
  rows.value.forEach((r) => map.set(r.customerName, (map.get(r.customerName) || 0) + r.outstanding))
  return [...map.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
})
const unduh = () => unduhExcel(`rekap-piutang${[from.value, to.value].filter(Boolean).map((d) => "_" + d).join("")}.xlsx`, [sheetDariKolom('PIUTANG', columns, rows.value)])
</script>

<template>
  <div>
    <PageHeader title="Rekap Piutang" subtitle="Posisi piutang per invoice dan per customer.">
      <template #actions>
        <button class="btn-primary" :disabled="!rows.length" @click="unduh">Unduh Excel</button>
      </template>
    </PageHeader>

    <ReportFilters v-model:from="from" v-model:to="to">
      <div>
        <label class="label">Customer</label>
        <select v-model="customerId" class="input w-52">
          <option value="semua">Semua customer</option>
          <option v-for="c in db.customers" :key="c.id" :value="c.id">{{ c.name }}</option>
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
      <StatCard label="Total Piutang" :value="rupiah(rows.reduce((a, r) => a + r.outstanding, 0))" tone="perhatian" />
      <StatCard label="Lewat Jatuh Tempo" :value="rows.filter((r) => r.overdue).length" tone="masalah" />
    </div>

    <div v-if="perCustomer.length" class="mb-6 card-pad">
      <h2 class="mb-3 text-sm font-semibold text-slate-800">Piutang per Customer</h2>
      <div class="space-y-2">
        <div v-for="[name, value] in perCustomer" :key="name" class="flex items-center gap-3 text-sm">
          <span class="w-48 shrink-0 truncate text-slate-600">{{ name }}</span>
          <div class="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div class="h-full rounded-full bg-amber-400" :style="{ width: (value / perCustomer[0][1]) * 100 + '%' }" />
          </div>
          <span class="w-36 text-right font-medium">{{ rupiah(value) }}</span>
        </div>
      </div>
    </div>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari customer atau invoice..." :page-size="15">
      <template #cell-noFaktur="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-invoice-detail', params: { id: row.id } }">{{ row.noFaktur }}</RouterLink>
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
          <td colspan="9" class="text-right">Total</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.total, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.paid, 0)) }}</td>
          <td colspan="4"></td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.outstanding, 0)) }}</td>
          <td></td>
        </tr>
      </template>
    </DataTable>
  </div>
</template>
