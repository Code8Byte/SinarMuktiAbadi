<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatCard from '@/shared/components/StatCard.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import ReportFilters from './ReportFilters.vue'
import { useDateRange } from './useDateRange'
import { purchaseInvoiceRows } from '@/services/purchasing'
import { rupiah, tanggal } from '@/shared/utils/format'
import { unduhExcel, sheetDariKolom } from '@/shared/utils/excel'
import { sheetsPembelian } from '@/services/rekap'

const { from, to, inRange } = useDateRange()
const status = ref('semua')
const payment = ref('semua')

const rows = computed(() =>
  purchaseInvoiceRows()
    .filter((r) => inRange(r.invoiceDate))
    .filter((r) => status.value === 'semua' || r.status === status.value)
    .filter((r) => payment.value === 'semua' || r.paymentType === payment.value),
)

const columns = [
  { key: 'invoiceDate', label: 'Tanggal', raw: (r) => r.invoiceDate },
  { key: 'invoiceNo', label: 'No. Invoice' },
  { key: 'supplierName', label: 'Supplier' },
  { key: 'paymentType', label: 'Pembayaran', raw: (r) => (r.paymentType === 'cash' ? 'Cash' : 'Tempo') },
  { key: 'dpp', label: 'DPP', align: 'right', raw: (r) => r.dpp },
  { key: 'ppn', label: 'PPN', align: 'right', raw: (r) => r.ppn },
  { key: 'total', label: 'Total', align: 'right', raw: (r) => r.total },
  { key: 'paid', label: 'Dibayar', align: 'right', raw: (r) => r.paid },
  { key: 'outstanding', label: 'Sisa', align: 'right', raw: (r) => r.outstanding },
  { key: 'status', label: 'Status' },
]

const sum = (key) => rows.value.reduce((a, r) => a + Number(r[key] || 0), 0)
const unduh = () => unduhExcel(`rekap-pembelian${[from.value, to.value].filter(Boolean).map((d) => "_" + d).join("")}.xlsx`, sheetsPembelian(rows.value))
</script>

<template>
  <div>
    <PageHeader title="Rekap Pembelian" subtitle="Seluruh invoice supplier beserta status pembayarannya.">
      <template #actions>
        <button class="btn-primary" :disabled="!rows.length" @click="unduh">Unduh Excel</button>
      </template>
    </PageHeader>

    <ReportFilters v-model:from="from" v-model:to="to">
      <div>
        <label class="label">Status</label>
        <select v-model="status" class="input w-40">
          <option value="semua">Semua</option>
          <option value="belum">Belum Lunas</option>
          <option value="dp">DP / Sebagian</option>
          <option value="lunas">Lunas</option>
        </select>
      </div>
      <div>
        <label class="label">Pembayaran</label>
        <select v-model="payment" class="input w-36">
          <option value="semua">Semua</option>
          <option value="cash">Cash</option>
          <option value="tempo">Tempo</option>
        </select>
      </div>
    </ReportFilters>

    <div class="mb-6 grid gap-4 sm:grid-cols-4">
      <StatCard label="Jumlah Invoice" :value="rows.length" />
      <StatCard label="Total Pembelian" :value="rupiah(sum('total'))" />
      <StatCard label="Sudah Dibayar" :value="rupiah(sum('paid'))" />
      <StatCard label="Sisa Hutang" :value="rupiah(sum('outstanding'))" tone="perhatian" />
    </div>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari invoice atau supplier..." :page-size="15">
      <template #cell-invoiceDate="{ row }">{{ tanggal(row.invoiceDate) }}</template>
      <template #cell-invoiceNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'purchase-invoice-detail', params: { id: row.id } }">{{ row.invoiceNo }}</RouterLink>
      </template>
      <template #cell-paymentType="{ row }"><StatusBadge :status="row.paymentType" /></template>
      <template #cell-dpp="{ row }">{{ rupiah(row.dpp) }}</template>
      <template #cell-ppn="{ row }">{{ rupiah(row.ppn) }}</template>
      <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
      <template #cell-paid="{ row }">{{ rupiah(row.paid) }}</template>
      <template #cell-outstanding="{ row }">{{ rupiah(row.outstanding) }}</template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #footer="{ rows: visible }">
        <tr>
          <td colspan="5" class="text-right">Total</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.dpp, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.ppn, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.total, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.paid, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.outstanding, 0)) }}</td>
          <td></td>
        </tr>
      </template>
    </DataTable>
  </div>
</template>
