<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatCard from '@/shared/components/StatCard.vue'
import ReportFilters from './ReportFilters.vue'
import { useDateRange } from './useDateRange'
import { db, find } from '@/services/db'
import { itemStock } from '@/services/purchasing'
import { rupiah, tanggal } from '@/shared/utils/format'
import { unduhExcel, sheetDariKolom } from '@/shared/utils/excel'

const { from, to, inRange } = useDateRange()
const supplierId = ref('semua')

const rows = computed(() =>
  db.items
    .map((i) => {
      const inv = find('purchaseInvoices', i.purchaseInvoiceId)
      const supplier = inv ? db.suppliers.find((s) => s.id === inv.supplierId) : null
      return {
        ...i,
        invoiceNo: inv?.invoiceNo || '-',
        invoiceDate: inv?.invoiceDate || '',
        supplierId: supplier?.id || null,
        supplierName: supplier?.name || '-',
        stock: itemStock(i),
        stockValue: itemStock(i) * Number(i.unitPrice || 0),
      }
    })
    .filter((r) => inRange(r.invoiceDate))
    .filter((r) => supplierId.value === 'semua' || r.supplierId === Number(supplierId.value)),
)

const columns = [
  { key: 'invoiceDate', label: 'Tgl Masuk', raw: (r) => r.invoiceDate },
  { key: 'code', label: 'Kode' },
  { key: 'name', label: 'Nama Barang' },
  { key: 'supplierName', label: 'Supplier' },
  { key: 'invoiceNo', label: 'Invoice Supplier' },
  { key: 'qty', label: 'Masuk', align: 'right' },
  { key: 'qtyOut', label: 'Keluar', align: 'right', raw: (r) => r.qtyOut || 0 },
  { key: 'stock', label: 'Sisa', align: 'right' },
  { key: 'unitPrice', label: 'Harga Beli', align: 'right', raw: (r) => r.unitPrice },
  { key: 'stockValue', label: 'Nilai Sisa', align: 'right', raw: (r) => r.stockValue },
]
const unduh = () => unduhExcel(`rekap-barang${[from.value, to.value].filter(Boolean).map((d) => "_" + d).join("")}.xlsx`, [sheetDariKolom('BARANG', columns, rows.value)])
</script>

<template>
  <div>
    <PageHeader title="Rekap Barang" subtitle="Barang masuk dari pembelian, keluar lewat surat jalan.">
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
    </ReportFilters>

    <div class="mb-6 grid gap-4 sm:grid-cols-3">
      <StatCard label="Jumlah Item" :value="rows.length" />
      <StatCard label="Nilai Pembelian" :value="rupiah(rows.reduce((a, r) => a + r.subtotal, 0))" tone="jalan" />
      <StatCard label="Nilai Stok Tersisa" :value="rupiah(rows.reduce((a, r) => a + r.stockValue, 0))" tone="selesai" />
    </div>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari barang atau supplier..." :page-size="15">
      <template #cell-invoiceDate="{ row }">{{ tanggal(row.invoiceDate) }}</template>
      <template #cell-code="{ row }"><span class="font-mono text-xs text-slate-500">{{ row.code }}</span></template>
      <template #cell-name="{ row }"><span class="font-medium text-slate-800">{{ row.name }}</span></template>
      <template #cell-qty="{ row }">{{ row.qty }} {{ row.unit }}</template>
      <template #cell-qtyOut="{ row }">{{ row.qtyOut || 0 }}</template>
      <template #cell-stock="{ row }">{{ row.stock }}</template>
      <template #cell-unitPrice="{ row }">{{ rupiah(row.unitPrice) }}</template>
      <template #cell-stockValue="{ row }">{{ rupiah(row.stockValue) }}</template>
      <template #footer="{ rows: visible }">
        <tr>
          <td colspan="9" class="text-right">Total nilai sisa</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.stockValue, 0)) }}</td>
        </tr>
      </template>
    </DataTable>
  </div>
</template>
