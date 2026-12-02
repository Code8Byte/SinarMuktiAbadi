<script setup>
import { computed } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import { db, find } from '@/services/db'
import { itemStock, kunciNama, pasanganNamaMirip, samakanNama } from '@/services/purchasing'
import { konfirmasi } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'
const { can } = usePermission()
const mirip = computed(() => pasanganNamaMirip())
async function samakan(dari, ke) {
  if (await konfirmasi(`Ganti nama semua barang "${dari}" menjadi "${ke}"?`)) samakanNama(dari, ke)
}
import { rupiah } from '@/shared/utils/format'

// Satu baris per nama barang: lot dari nota berbeda dijumlah jadi satu.
const unik = (xs) => [...new Set(xs)].join(', ')
const rows = computed(() => {
  const grup = new Map()
  for (const i of db.items) {
    const k = kunciNama(i)
    if (!grup.has(k)) grup.set(k, [])
    grup.get(k).push(i)
  }
  return [...grup.values()].map((lots) => {
    const inv = lots.map((i) => find('purchaseInvoices', i.purchaseInvoiceId))
    const harga = lots.map((i) => Number(i.unitPrice || 0))
    return {
      id: lots[0].id,
      code: lots.map((i) => i.code).join(', '),
      name: lots[0].name,
      unit: lots[0].unit,
      supplierName: unik(inv.map((v) => db.suppliers.find((s) => s.id === v?.supplierId)?.name || '-')),
      invoiceNo: unik(inv.map((v) => v?.invoiceNo || '-')),
      qty: lots.reduce((a, i) => a + Number(i.qty || 0), 0),
      qtyOut: lots.reduce((a, i) => a + Number(i.qtyOut || 0), 0),
      stock: lots.reduce((a, i) => a + itemStock(i), 0),
      hargaMin: Math.min(...harga),
      hargaMax: Math.max(...harga),
      nilaiStok: lots.reduce((a, i) => a + itemStock(i) * Number(i.unitPrice || 0), 0),
    }
  })
})

const columns = [
  { key: 'code', label: 'Kode' },
  { key: 'name', label: 'Nama Barang' },
  { key: 'supplierName', label: 'Supplier' },
  { key: 'invoiceNo', label: 'Invoice Supplier' },
  { key: 'qty', label: 'Qty Masuk', align: 'right' },
  { key: 'qtyOut', label: 'Qty Keluar', align: 'right' },
  { key: 'stock', label: 'Sisa', align: 'right' },
  { key: 'hargaMax', label: 'Harga Beli', align: 'right' },
]

</script>

<template>
  <div>
    <PageHeader title="Master Barang" subtitle="Barang bernama sama dari nota berbeda digabung jadi satu baris. Rincian per nota ada di halaman nota supplier.">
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
          <button class="btn-secondary btn-sm" @click="samakan(b, a)">Pakai "{{ a }}"</button>
          <button class="btn-secondary btn-sm" @click="samakan(a, b)">Pakai "{{ b }}"</button>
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
      <template #cell-hargaMax="{ row }">{{ row.hargaMin === row.hargaMax ? rupiah(row.hargaMax) : rupiah(row.hargaMin) + ' – ' + rupiah(row.hargaMax) }}</template>
      <template #footer="{ rows: visible }">
        <tr>
          <td colspan="6" class="text-right">Nilai stok tersisa</td>
          <td colspan="2" class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.nilaiStok, 0)) }}</td>
        </tr>
      </template>
    </DataTable>
  </div>
</template>
