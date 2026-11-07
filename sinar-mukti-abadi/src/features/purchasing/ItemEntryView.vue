<script setup>
import { computed, ref, watch } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import { db, find } from '@/services/db'
import { saveItem, itemsOf, itemStock, deleteItem } from '@/services/purchasing'
import { rupiah, tanggal } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()

const supplierId = ref(db.suppliers[0]?.id || null)
const purchaseInvoiceId = ref(null)

const invoiceOptions = computed(() => db.purchaseInvoices.filter((i) => i.supplierId === Number(supplierId.value)))

watch(
  invoiceOptions,
  (list) => {
    if (!list.some((i) => i.id === Number(purchaseInvoiceId.value))) {
      purchaseInvoiceId.value = list[0]?.id || null
    }
  },
  { immediate: true },
)

const selectedInvoice = computed(() => find('purchaseInvoices', purchaseInvoiceId.value))
const existingItems = computed(() => (purchaseInvoiceId.value ? itemsOf(purchaseInvoiceId.value) : []))

function blankRow() {
  return { name: '', unit: 'pcs', qty: 1, unitPrice: 0 }
}

const rows = ref([blankRow()])

const draftTotal = computed(() => rows.value.reduce((a, r) => a + Number(r.qty || 0) * Number(r.unitPrice || 0), 0))
const recordedTotal = computed(() => existingItems.value.reduce((a, i) => a + Number(i.subtotal || 0), 0))

function addRow() {
  rows.value.push(blankRow())
}

function removeRow(idx) {
  rows.value.splice(idx, 1)
  if (!rows.value.length) rows.value.push(blankRow())
}

function submit() {
  if (!purchaseInvoiceId.value) return toast.error('Pilih invoice supplier asal barang.')
  const valid = rows.value.filter((r) => r.name.trim() && Number(r.qty) > 0)
  if (!valid.length) return toast.error('Isi minimal satu baris barang dengan nama dan qty.')
  valid.forEach((r) => saveItem({ ...r, purchaseInvoiceId: Number(purchaseInvoiceId.value) }))
  toast.success(`${valid.length} barang disimpan ke invoice ${selectedInvoice.value.invoiceNo}.`)
  rows.value = [blankRow()]
}

function hapus(item) {
  if (!confirm(`Hapus barang "${item.name}"?`)) return
  const res = deleteItem(item.id)
  res.ok ? toast.success('Barang dihapus.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Input Barang" subtitle="Input barang per item. Setiap barang wajib memilih invoice supplier asalnya.">
      <template #actions>
        <RouterLink class="btn-secondary" :to="{ name: 'items' }">Lihat Master Barang</RouterLink>
      </template>
    </PageHeader>

    <EmptyState
      v-if="!db.purchaseInvoices.length"
      title="Belum ada invoice supplier"
      description="Barang hanya bisa diinput setelah invoice supplier dicatat, agar asal barang jelas."
    >
      <RouterLink class="btn-primary" :to="{ name: 'purchase-invoices' }">Catat Invoice Supplier</RouterLink>
    </EmptyState>

    <template v-else>
      <div class="card-pad">
        <h2 class="mb-4 text-sm font-semibold text-slate-800">Asal Barang</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label">Supplier</label>
            <select v-model="supplierId" class="input">
              <option v-for="s in db.suppliers" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Invoice Supplier</label>
            <select v-model="purchaseInvoiceId" class="input" :disabled="!invoiceOptions.length">
              <option v-for="i in invoiceOptions" :key="i.id" :value="i.id">{{ i.invoiceNo }} — {{ tanggal(i.invoiceDate) }}</option>
            </select>
            <p v-if="!invoiceOptions.length" class="mt-1.5 text-xs text-rose-600">Supplier ini belum punya invoice.</p>
          </div>
        </div>

        <div v-if="selectedInvoice" class="mt-4 flex flex-wrap items-center gap-4 rounded-lg bg-slate-50 px-4 py-3 text-sm">
          <span class="text-slate-500">Nilai invoice: <span class="font-semibold text-slate-800">{{ rupiah(selectedInvoice.total) }}</span></span>
          <StatusBadge :status="selectedInvoice.paymentType" />
          <span class="text-slate-500">Barang tercatat: <span class="font-semibold text-slate-800">{{ rupiah(recordedTotal) }}</span></span>
        </div>
      </div>

      <div class="mt-6 card">
        <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 class="text-sm font-semibold text-slate-800">Daftar Barang Baru</h2>
          <button class="btn-secondary btn-sm" @click="addRow">+ Baris</button>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th class="w-10">#</th><th>Nama Barang</th><th class="w-28">Qty</th><th class="w-28">Satuan</th><th class="w-40">Harga Satuan</th><th class="text-right">Subtotal</th><th class="w-10"></th></tr></thead>
            <tbody>
              <tr v-for="(r, idx) in rows" :key="idx">
                <td class="text-slate-400">{{ idx + 1 }}</td>
                <td><input v-model.trim="r.name" class="input" placeholder="Plat Besi 2mm" /></td>
                <td><input v-model.number="r.qty" class="input" type="number" min="0" step="1" /></td>
                <td><input v-model.trim="r.unit" class="input" /></td>
                <td><input v-model.number="r.unitPrice" class="input" type="number" min="0" step="1" /></td>
                <td class="text-right font-medium">{{ rupiah(Number(r.qty || 0) * Number(r.unitPrice || 0)) }}</td>
                <td>
                  <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="removeRow(idx)">&times;</button>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr><td colspan="5" class="text-right">Total</td><td class="text-right">{{ rupiah(draftTotal) }}</td><td></td></tr>
            </tfoot>
          </table>
        </div>
        <div class="flex justify-end gap-2 border-t border-slate-200 px-5 py-4">
          <button class="btn-secondary" @click="rows = [blankRow()]">Reset</button>
          <button class="btn-primary" :disabled="!purchaseInvoiceId" @click="submit">Simpan Barang</button>
        </div>
      </div>

      <div v-if="existingItems.length" class="mt-6 card">
        <div class="border-b border-slate-200 px-5 py-4">
          <h2 class="text-sm font-semibold text-slate-800">Barang pada {{ selectedInvoice?.invoiceNo }}</h2>
        </div>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Kode</th><th>Nama</th><th class="text-right">Qty</th><th class="text-right">Harga</th><th class="text-right">Subtotal</th><th class="text-right">Sisa</th><th></th></tr></thead>
            <tbody>
              <tr v-for="item in existingItems" :key="item.id">
                <td class="font-mono text-xs text-slate-500">{{ item.code }}</td>
                <td class="font-medium text-slate-800">{{ item.name }}</td>
                <td class="text-right">{{ item.qty }} {{ item.unit }}</td>
                <td class="text-right">{{ rupiah(item.unitPrice) }}</td>
                <td class="text-right">{{ rupiah(item.subtotal) }}</td>
                <td class="text-right">{{ itemStock(item) }}</td>
                <td class="text-right"><button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(item)">Hapus</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
