<script setup>
import { computed } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import { db, find } from '@/services/db'
import { itemStock, pasanganNamaMirip, samakanNama } from '@/services/purchasing'
import { usePermission } from '@/shared/composables/usePermission'
const { can } = usePermission()
const mirip = computed(() => pasanganNamaMirip())
import { rupiah } from '@/shared/utils/format'

const rows = computed(() =>
  db.items.map((i) => {
    const inv = find('purchaseInvoices', i.purchaseInvoiceId)
    const supplier = inv ? db.suppliers.find((s) => s.id === inv.supplierId) : null
    return {
      ...i,
      invoiceNo: inv?.invoiceNo || '-',
      supplierName: supplier?.name || '-',
      stock: itemStock(i),
    }
  }),
)

const columns = [
  { key: 'code', label: 'Kode' },
  { key: 'name', label: 'Nama Barang' },
  { key: 'supplierName', label: 'Supplier' },
  { key: 'invoiceNo', label: 'Invoice Supplier' },
  { key: 'qty', label: 'Qty Masuk', align: 'right' },
  { key: 'qtyOut', label: 'Qty Keluar', align: 'right' },
  { key: 'stock', label: 'Sisa', align: 'right' },
  { key: 'unitPrice', label: 'Harga Beli', align: 'right', raw: (r) => r.unitPrice },
]

</script>

<template>
  <div>
    <PageHeader title="Master Barang" subtitle="Barang dicatat di halaman nota supplier dan selalu terhubung ke nota asalnya.">
      <template #actions>
        <RouterLink class="btn-primary" :to="{ name: 'purchase-invoices' }">Catat Barang lewat Nota Supplier</RouterLink>
      </template>
    </PageHeader>

    <div v-if="mirip.length && can('item.manage')" class="card mb-4 p-4">
      <h2 class="text-sm font-semibold text-slate-800">Nama barang hampir sama ({{ mirip.length }})</h2>
      <p class="mb-2 text-xs text-slate-500">Cek dulu: kalau memang barang yang sama, pilih nama yang dipakai supaya stoknya jadi satu.</p>
      <ul class="divide-y divide-slate-100 text-sm">
        <li v-for="[a, b] in mirip" :key="a + '|' + b" class="flex flex-wrap items-center gap-2 py-2">
          <span class="flex-1">"{{ a }}" ↔ "{{ b }}"</span>
          <button class="btn-secondary btn-sm" @click="samakanNama(b, a)">Pakai "{{ a }}"</button>
          <button class="btn-secondary btn-sm" @click="samakanNama(a, b)">Pakai "{{ b }}"</button>
        </li>
      </ul>
    </div>

    <EmptyState
      v-if="!rows.length"
      title="Belum ada barang"
      description="Barang dicatat di halaman nota supplier: Pembelian → buka nota → isi barang."
    >
      <RouterLink class="btn-primary" :to="{ name: 'purchase-invoices' }">Catat Barang lewat Nota Supplier</RouterLink>
    </EmptyState>

    <DataTable v-else :columns="columns" :rows="rows" search-placeholder="Cari barang atau supplier...">
      <template #cell-code="{ row }"><span class="font-mono text-xs text-slate-500">{{ row.code }}</span></template>
      <template #cell-name="{ row }"><span class="font-medium text-slate-800">{{ row.name }}</span></template>
      <template #cell-qty="{ row }">{{ row.qty }} {{ row.unit }}</template>
      <template #cell-qtyOut="{ row }">{{ row.qtyOut || 0 }} {{ row.unit }}</template>
      <template #cell-stock="{ row }">
        <span :class="row.stock > 0 ? 'font-medium text-emerald-700' : 'text-slate-400'">{{ row.stock }} {{ row.unit }}</span>
      </template>
      <template #cell-unitPrice="{ row }">{{ rupiah(row.unitPrice) }}</template>
      <template #footer="{ rows: visible }">
        <tr>
          <td colspan="6" class="text-right">Nilai stok tersisa</td>
          <td colspan="2" class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.stock * Number(r.unitPrice || 0), 0)) }}</td>
        </tr>
      </template>
    </DataTable>
  </div>
</template>
