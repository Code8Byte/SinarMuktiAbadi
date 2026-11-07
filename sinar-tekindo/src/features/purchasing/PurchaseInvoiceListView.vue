<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import AppModal from '@/shared/components/AppModal.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import { db } from '@/services/db'
import { purchaseInvoiceRows, savePurchaseInvoice, deletePurchaseInvoice, computeTotals, PPN_RATE } from '@/services/purchasing'
import { rupiah, tanggal, today, addDays } from '@/shared/utils/format'
import { features } from '@/config/company'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()
const open = ref(false)
const editingId = ref(null)
const form = ref(blank())

function blank() {
  return {
    supplierId: db.suppliers[0]?.id || null,
    invoiceNo: '',
    invoiceDate: today(),
    paymentType: 'tempo',
    dueDate: addDays(today(), 30),
    dpp: 0,
    note: '',
  }
}

const preview = computed(() => computeTotals(form.value.dpp, features.ppn))
const rows = computed(() => purchaseInvoiceRows())

const columns = [
  { key: 'invoiceNo', label: 'No. Invoice' },
  { key: 'supplierName', label: 'Supplier' },
  { key: 'invoiceDate', label: 'Tanggal', raw: (r) => r.invoiceDate },
  { key: 'paymentType', label: 'Pembayaran' },
  { key: 'dueDate', label: 'Jatuh Tempo', raw: (r) => r.dueDate },
  { key: 'itemCount', label: 'Item', align: 'right' },
  { key: 'total', label: 'Total', align: 'right', raw: (r) => r.total },
  { key: 'outstanding', label: 'Sisa Hutang', align: 'right', raw: (r) => r.outstanding },
  { key: 'status', label: 'Status' },
  { key: 'aksi', label: '' },
]

function create() {
  editingId.value = null
  form.value = blank()
  open.value = true
}

function edit(row) {
  editingId.value = row.id
  form.value = {
    supplierId: row.supplierId,
    invoiceNo: row.invoiceNo,
    invoiceDate: row.invoiceDate,
    paymentType: row.paymentType,
    dueDate: row.dueDate || addDays(row.invoiceDate, 30),
    dpp: row.dpp,
    note: row.note || '',
  }
  open.value = true
}

function submit() {
  const f = form.value
  if (!f.supplierId) return toast.error('Pilih supplier terlebih dahulu.')
  if (!f.invoiceNo.trim()) return toast.error('Nomor invoice supplier wajib diisi.')
  if (Number(f.dpp) <= 0) return toast.error('Nilai invoice harus lebih dari nol.')
  if (f.paymentType === 'tempo' && !f.dueDate) return toast.error('Invoice tempo wajib punya tanggal jatuh tempo.')
  savePurchaseInvoice({ ...f, supplierId: Number(f.supplierId), dpp: Number(f.dpp) }, editingId.value)
  toast.success(editingId.value ? 'Invoice supplier diperbarui.' : 'Invoice supplier disimpan.')
  open.value = false
}

function hapus(row) {
  if (!confirm(`Hapus invoice "${row.invoiceNo}"?`)) return
  const res = deletePurchaseInvoice(row.id)
  res.ok ? toast.success('Invoice dihapus.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Invoice Supplier" subtitle="Catat invoice pembelian, lalu input barangnya per item.">
      <template #actions>
        <button class="btn-primary" :disabled="!db.suppliers.length" @click="create">Tambah Invoice</button>
      </template>
    </PageHeader>

    <EmptyState v-if="!db.suppliers.length" title="Belum ada supplier" description="Tambahkan supplier terlebih dahulu sebelum mencatat invoice pembelian.">
      <RouterLink class="btn-primary" :to="{ name: 'suppliers' }">Kelola Supplier</RouterLink>
    </EmptyState>

    <DataTable v-else :columns="columns" :rows="rows" search-placeholder="Cari nomor invoice atau supplier...">
      <template #cell-invoiceNo="{ row }">
        <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'purchase-invoice-detail', params: { id: row.id } }">{{ row.invoiceNo }}</RouterLink>
      </template>
      <template #cell-invoiceDate="{ row }">{{ tanggal(row.invoiceDate) }}</template>
      <template #cell-paymentType="{ row }"><StatusBadge :status="row.paymentType" /></template>
      <template #cell-dueDate="{ row }">{{ row.dueDate ? tanggal(row.dueDate) : '-' }}</template>
      <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
      <template #cell-outstanding="{ row }">{{ rupiah(row.outstanding) }}</template>
      <template #cell-status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end gap-1">
          <button class="btn-ghost btn-sm" @click="edit(row)">Ubah</button>
          <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(row)">Hapus</button>
        </div>
      </template>
      <template #footer="{ rows: visible }">
        <tr>
          <td colspan="6" class="text-right">Total</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.total, 0)) }}</td>
          <td class="text-right">{{ rupiah(visible.reduce((a, r) => a + r.outstanding, 0)) }}</td>
          <td colspan="2"></td>
        </tr>
      </template>
    </DataTable>

    <AppModal v-model="open" :title="editingId ? 'Ubah Invoice Supplier' : 'Tambah Invoice Supplier'">
      <form id="pi-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="submit">
        <div class="sm:col-span-2">
          <label class="label">Supplier</label>
          <select v-model="form.supplierId" class="input">
            <option v-for="s in db.suppliers" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
        </div>
        <div>
          <label class="label">Nomor Invoice Supplier</label>
          <input v-model.trim="form.invoiceNo" class="input" placeholder="INV-BN-00123" />
        </div>
        <div>
          <label class="label">Tanggal Invoice</label>
          <input v-model="form.invoiceDate" class="input" type="date" />
        </div>
        <div>
          <label class="label">Jenis Pembayaran</label>
          <select v-model="form.paymentType" class="input">
            <option value="cash">Cash</option>
            <option value="tempo">Tempo</option>
          </select>
        </div>
        <div>
          <label class="label">Jatuh Tempo</label>
          <input v-model="form.dueDate" class="input" type="date" :disabled="form.paymentType === 'cash'" />
        </div>
        <div>
          <label class="label">Nilai Invoice (DPP)</label>
          <input v-model.number="form.dpp" class="input" type="number" min="0" step="1" />
        </div>
        <p v-if="features.ppn" class="flex items-end pb-2 text-sm text-slate-500">
          PPN {{ Math.round(PPN_RATE * 100) }}% dikenakan otomatis.
        </p>
        <div class="sm:col-span-2">
          <label class="label">Catatan</label>
          <input v-model.trim="form.note" class="input" />
        </div>

        <div class="sm:col-span-2 rounded-lg bg-slate-50 p-4 text-sm">
          <div class="flex justify-between py-0.5"><span class="text-slate-500">DPP</span><span>{{ rupiah(preview.dpp) }}</span></div>
          <div class="flex justify-between py-0.5"><span class="text-slate-500">PPN</span><span>{{ rupiah(preview.ppn) }}</span></div>
          <div class="mt-1 flex justify-between border-t border-slate-200 pt-2 font-semibold"><span>Total</span><span>{{ rupiah(preview.total) }}</span></div>
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="open = false">Batal</button>
        <button class="btn-primary" type="submit" form="pi-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
