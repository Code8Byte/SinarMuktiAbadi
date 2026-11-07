<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import { db } from '@/services/db'
import { outstandingInvoicesOfCustomer, createBillingLetter, deleteBillingLetter, customerOf } from '@/services/sales'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()
const router = useRouter()

const customerId = ref(db.customers[0]?.id || null)
const issuedAt = ref(today())
const note = ref('')
const selected = ref([])

const outstandingInvoices = computed(() => (customerId.value ? outstandingInvoicesOfCustomer(customerId.value) : []))
const allInvoicesOfCustomer = computed(() => db.salesInvoices.filter((i) => i.customerId === Number(customerId.value)))

watch(outstandingInvoices, (list) => {
  selected.value = list.map((i) => i.id)
}, { immediate: true })

const selectedTotal = computed(() =>
  outstandingInvoices.value.filter((i) => selected.value.includes(i.id)).reduce((a, i) => a + i.outstanding, 0),
)

function toggleAll() {
  selected.value = selected.value.length === outstandingInvoices.value.length ? [] : outstandingInvoices.value.map((i) => i.id)
}

function submit() {
  if (!customerId.value) return toast.error('Pilih customer.')
  const res = createBillingLetter({ customerId: customerId.value, issuedAt: issuedAt.value, note: note.value, invoiceIds: selected.value })
  if (!res.ok) return toast.error(res.message)
  toast.success(`Surat tagihan ${res.row.letterNo} dibuat.`)
  router.push({ name: 'billing-letter-detail', params: { id: res.row.id } })
}

const letters = computed(() =>
  db.billingLetters.map((l) => ({
    ...l,
    customerName: customerOf(l)?.name || '-',
    jumlahInvoice: l.invoices.length,
  })),
)

const letterColumns = [
  { key: 'letterNo', label: 'No. Surat Tagihan' },
  { key: 'customerName', label: 'Customer' },
  { key: 'issuedAt', label: 'Tanggal', raw: (r) => r.issuedAt },
  { key: 'jumlahInvoice', label: 'Jumlah Invoice', align: 'right' },
  { key: 'total', label: 'Total Tagihan', align: 'right', raw: (r) => r.total },
  { key: 'aksi', label: '' },
]

function hapus(row) {
  if (!confirm(`Hapus surat tagihan ${row.letterNo}?`)) return
  deleteBillingLetter(row.id)
  toast.success('Surat tagihan dihapus.')
}
</script>

<template>
  <div>
    <PageHeader title="Surat Tagihan" subtitle="Pilih customer, sistem menampilkan hanya invoice yang belum lunas beserta nominalnya." />

    <div class="card">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">Buat Surat Tagihan</h2>
      </div>

      <div class="grid gap-4 p-5 sm:grid-cols-3">
        <div>
          <label class="label">Customer</label>
          <select v-model="customerId" class="input">
            <option v-for="c in db.customers" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <div>
          <label class="label">Tanggal Surat</label>
          <input v-model="issuedAt" class="input" type="date" />
        </div>
        <div>
          <label class="label">Catatan</label>
          <input v-model.trim="note" class="input" placeholder="Mohon pembayaran segera" />
        </div>
      </div>

      <div class="border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
        Customer ini punya <span class="font-semibold">{{ allInvoicesOfCustomer.length }}</span> invoice,
        <span class="font-semibold text-rose-600">{{ outstandingInvoices.length }}</span> di antaranya belum lunas.
      </div>

      <div class="table-wrap">
        <table class="tbl">
          <thead>
            <tr>
              <th class="w-10">
                <input
                  type="checkbox" class="h-4 w-4 rounded border-slate-300"
                  :checked="outstandingInvoices.length > 0 && selected.length === outstandingInvoices.length"
                  :disabled="!outstandingInvoices.length" @change="toggleAll"
                />
              </th>
              <th>No. Invoice</th><th>Tanggal</th><th>Jatuh Tempo</th>
              <th class="text-right">Total</th><th class="text-right">Dibayar</th><th class="text-right">Sisa Tagihan</th><th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="inv in outstandingInvoices" :key="inv.id">
              <td><input v-model="selected" type="checkbox" :value="inv.id" class="h-4 w-4 rounded border-slate-300" /></td>
              <td class="font-medium text-slate-800">{{ inv.invoiceNo }}</td>
              <td>{{ tanggal(inv.invoiceDate) }}</td>
              <td>{{ inv.dueDate ? tanggal(inv.dueDate) : '-' }}</td>
              <td class="text-right">{{ rupiah(inv.total) }}</td>
              <td class="text-right">{{ rupiah(inv.paid) }}</td>
              <td class="text-right font-semibold">{{ rupiah(inv.outstanding) }}</td>
              <td><StatusBadge :status="inv.status" /></td>
            </tr>
            <tr v-if="!outstandingInvoices.length">
              <td colspan="8" class="py-10 text-center text-slate-400">Tidak ada invoice belum lunas untuk customer ini.</td>
            </tr>
          </tbody>
          <tfoot v-if="outstandingInvoices.length">
            <tr><td colspan="6" class="text-right">Total tagihan dipilih</td><td class="text-right text-base">{{ rupiah(selectedTotal) }}</td><td></td></tr>
          </tfoot>
        </table>
      </div>

      <div class="flex justify-end border-t border-slate-200 px-5 py-4">
        <button class="btn-primary" :disabled="!selected.length" @click="submit">Buat &amp; Cetak Surat Tagihan</button>
      </div>
    </div>

    <div class="mt-8">
      <h2 class="mb-3 text-sm font-semibold text-slate-800">Riwayat Surat Tagihan</h2>
      <DataTable :columns="letterColumns" :rows="letters" search-placeholder="Cari surat tagihan..." empty-text="Belum ada surat tagihan.">
        <template #cell-letterNo="{ row }">
          <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'billing-letter-detail', params: { id: row.id } }">{{ row.letterNo }}</RouterLink>
        </template>
        <template #cell-issuedAt="{ row }">{{ tanggal(row.issuedAt) }}</template>
        <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
        <template #cell-aksi="{ row }">
          <div class="flex justify-end gap-1">
            <RouterLink class="btn-ghost btn-sm" :to="{ name: 'billing-letter-detail', params: { id: row.id } }">Cetak</RouterLink>
            <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(row)">Hapus</button>
          </div>
        </template>
      </DataTable>
    </div>
  </div>
</template>
