<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatCard from '@/shared/components/StatCard.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import ReportFilters from './ReportFilters.vue'
import { useDateRange } from './useDateRange'
import { db } from '@/services/db'
import { salesInvoiceRows } from '@/services/sales'
import { features } from '@/config/company'
import { rupiah, tanggal } from '@/shared/utils/format'
import { unduhExcel, sheetDariKolom } from '@/shared/utils/excel'
import { sheetsPenjualan } from '@/services/rekap'

const { from, to, inRange } = useDateRange()
const status = ref('semua')
const faktur = ref('semua')
const customerId = ref('semua')

const FAKTUR_LABEL = { sudah: 'Sudah Faktur', belum: 'Belum Faktur', tanpa: 'Tanpa Faktur' }

const rows = computed(() =>
  salesInvoiceRows()
    .filter((r) => inRange(r.invoiceDate))
    .filter((r) => status.value === 'semua' || r.status === status.value)
    .filter((r) => faktur.value === 'semua' || r.fakturStatus === faktur.value)
    .filter((r) => customerId.value === 'semua' || r.customerId === Number(customerId.value)),
)

const columns = [
  { key: 'invoiceDate', label: 'Tanggal', raw: (r) => r.invoiceDate },
  { key: 'invoiceNo', label: 'No. Invoice' },
  { key: 'customerName', label: 'Customer' },
  { key: 'soNo', label: 'No. SO' },
  { key: 'fakturStatus', label: 'Faktur', raw: (r) => FAKTUR_LABEL[r.fakturStatus] },
  { key: 'paymentType', label: 'Pembayaran', raw: (r) => (r.paymentType === 'cash' ? 'Cash' : 'Tempo') },
  { key: 'dpp', label: 'DPP', align: 'right', raw: (r) => r.dpp },
  ...(features.ppn ? [{ key: 'ppn', label: 'PPN', align: 'right', raw: (r) => r.ppn }] : []),
  { key: 'total', label: 'Total', align: 'right', raw: (r) => r.total },
  { key: 'paid', label: 'Dibayar', align: 'right', raw: (r) => r.paid },
  { key: 'status', label: 'Status' },
]
const unduh = () => unduhExcel(`rekap-penjualan${[from.value, to.value].filter(Boolean).map((d) => "_" + d).join("")}.xlsx`, sheetsPenjualan(rows.value))
</script>

<template>
  <div>
    <PageHeader title="Rekap Penjualan" subtitle="Seluruh invoice penjualan beserta status faktur dan pembayaran.">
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
      <div v-if="features.fakturStatuses.length > 1">
        <label class="label">Faktur</label>
        <select v-model="faktur" class="input w-40">
          <option value="semua">Semua</option>
          <option v-for="s in features.fakturStatuses" :key="s" :value="s">{{ FAKTUR_LABEL[s] }}</option>
        </select>
      </div>
      <div>
        <label class="label">Status Bayar</label>
        <select v-model="status" class="input w-40">
          <option value="semua">Semua</option>
          <option value="belum">Belum Lunas</option>
          <option value="dp">DP / Sebagian</option>
          <option value="lunas">Lunas</option>
        </select>
      </div>
    </ReportFilters>

    <div class="mb-6 grid gap-4 sm:grid-cols-4">
      <StatCard label="Jumlah Invoice" :value="rows.length" />
      <StatCard label="Total Penjualan" :value="rupiah(rows.reduce((a, r) => a + r.total, 0))" tone="jalan" />
      <StatCard label="Sudah Diterima" :value="rupiah(rows.reduce((a, r) => a + r.paid, 0))" tone="selesai" />
      <StatCard label="Sisa Piutang" :value="rupiah(rows.reduce((a, r) => a + r.outstanding, 0))" tone="perhatian" />
    </div>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari invoice, customer, atau SO..." :page-size="15">
      <template #cell-invoiceDate="{ row }">{{ tanggal(row.invoiceDate) }}</template>
      <template #cell-invoiceNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-invoice-detail', params: { id: row.id } }">{{ row.invoiceNo }}</RouterLink>
      </template>
      <template #cell-fakturStatus="{ row }"><StatusBadge :status="row.fakturStatus === 'belum' ? 'belum_faktur' : row.fakturStatus" /></template>
      <template #cell-paymentType="{ row }"><StatusBadge :status="row.paymentType" /></template>
      <template #cell-dpp="{ row }">{{ rupiah(row.dpp) }}</template>
      <template #cell-ppn="{ row }">{{ rupiah(row.ppn) }}</template>
      <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
      <template #cell-paid="{ row }">{{ rupiah(row.paid) }}</template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #footer="{ rows: visible }">
        <tr>
          <td :colspan="features.ppn ? 6 : 6" class="text-right">Total</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.dpp, 0)) }}</td>
          <td v-if="features.ppn" class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.ppn, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.total, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.paid, 0)) }}</td>
          <td></td>
        </tr>
      </template>
    </DataTable>
  </div>
</template>
