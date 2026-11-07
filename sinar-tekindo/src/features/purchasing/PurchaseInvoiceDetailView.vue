<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { find } from '@/services/db'
import {
  itemsOf, paymentsOf, invoiceSummary, supplierOf,
  recordPurchasePayment, deletePurchasePayment, saveItem, deleteItem, itemStock,
} from '@/services/purchasing'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'

const route = useRoute()
const toast = useToast()
const { can } = usePermission()

const invoice = computed(() => find('purchaseInvoices', route.params.id))
const summary = computed(() => (invoice.value ? invoiceSummary(invoice.value) : null))
const items = computed(() => (invoice.value ? itemsOf(invoice.value.id) : []))
const payments = computed(() => (invoice.value ? paymentsOf(invoice.value.id) : []))

const payOpen = ref(false)
const payForm = ref({ paidAt: today(), amount: 0, method: 'transfer', note: '' })

const itemOpen = ref(false)
const itemForm = ref({ name: '', unit: 'pcs', qty: 1, unitPrice: 0 })

function openPay() {
  payForm.value = { paidAt: today(), amount: summary.value.outstanding, method: 'transfer', note: '' }
  payOpen.value = true
}

function submitPay() {
  const res = recordPurchasePayment({ ...payForm.value, purchaseInvoiceId: invoice.value.id, amount: Number(payForm.value.amount) })
  if (!res.ok) return toast.error(res.message)
  toast.success('Pembayaran dicatat.')
  payOpen.value = false
}

function submitItem() {
  const f = itemForm.value
  if (!f.name.trim()) return toast.error('Nama barang wajib diisi.')
  if (Number(f.qty) <= 0) return toast.error('Qty harus lebih dari nol.')
  saveItem({ ...f, purchaseInvoiceId: invoice.value.id })
  toast.success('Barang ditambahkan ke invoice ini.')
  itemForm.value = { name: '', unit: 'pcs', qty: 1, unitPrice: 0 }
  itemOpen.value = false
}

function hapusItem(item) {
  if (!confirm(`Hapus barang "${item.name}"?`)) return
  const res = deleteItem(item.id)
  res.ok ? toast.success('Barang dihapus.') : toast.error(res.message)
}

function hapusPayment(p) {
  if (!confirm('Hapus pembayaran ini?')) return
  deletePurchasePayment(p.id)
  toast.success('Pembayaran dihapus.')
}

const itemTotal = computed(() => items.value.reduce((a, i) => a + Number(i.subtotal || 0), 0))
</script>

<template>
  <div v-if="!invoice" class="card-pad text-center text-slate-500">Invoice tidak ditemukan.</div>
  <div v-else>
    <PageHeader :title="invoice.invoiceNo" :subtitle="supplierOf(invoice)?.name">
      <template #actions>
        <RouterLink class="btn-secondary" :to="{ name: 'purchase-invoices' }">Kembali</RouterLink>
        <button v-if="can('item.manage')" class="btn-secondary" @click="itemOpen = true">Tambah Barang</button>
        <button v-if="can('purchase.payment.record')" class="btn-primary" :disabled="summary.outstanding <= 0" @click="openPay">Catat Pembayaran</button>
      </template>
    </PageHeader>

    <div class="grid gap-6 lg:grid-cols-3">
      <div class="card-pad lg:col-span-2">
        <h2 class="mb-4 text-sm font-semibold text-slate-800">Informasi Invoice</h2>
        <dl class="grid gap-4 text-sm sm:grid-cols-2">
          <div><dt class="text-slate-500">Supplier</dt><dd class="font-medium">{{ supplierOf(invoice)?.name }}</dd></div>
          <div><dt class="text-slate-500">Tanggal Invoice</dt><dd class="font-medium">{{ tanggal(invoice.invoiceDate) }}</dd></div>
          <div><dt class="text-slate-500">Pembayaran</dt><dd><StatusBadge :status="invoice.paymentType" /></dd></div>
          <div><dt class="text-slate-500">Jatuh Tempo</dt><dd class="font-medium">{{ invoice.dueDate ? tanggal(invoice.dueDate) : '-' }}</dd></div>
          <div><dt class="text-slate-500">Catatan</dt><dd class="font-medium">{{ invoice.note || '-' }}</dd></div>
        </dl>
      </div>

      <div class="card-pad">
        <h2 class="mb-4 text-sm font-semibold text-slate-800">Status Hutang</h2>
        <div class="space-y-2 text-sm">
          <div class="flex justify-between"><span class="text-slate-500">DPP</span><span>{{ rupiah(invoice.dpp) }}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">PPN</span><span>{{ rupiah(invoice.ppn) }}</span></div>
          <div class="flex justify-between border-t border-slate-200 pt-2 font-semibold"><span>Total</span><span>{{ rupiah(invoice.total) }}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Sudah dibayar</span><span class="text-emerald-700">{{ rupiah(summary.paid) }}</span></div>
          <div class="flex justify-between font-semibold"><span>Sisa</span><span class="text-rose-600">{{ rupiah(summary.outstanding) }}</span></div>
          <div class="pt-2"><StatusBadge :status="summary.status" /></div>
        </div>
      </div>
    </div>

    <div class="mt-6 card">
      <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 class="text-sm font-semibold text-slate-800">Barang pada Invoice Ini</h2>
          <p class="text-xs text-slate-500">Setiap barang wajib terhubung ke invoice supplier asalnya.</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Kode</th><th>Nama Barang</th><th class="text-right">Qty</th><th class="text-right">Harga Satuan</th><th class="text-right">Subtotal</th><th class="text-right">Sisa Stok</th><th></th></tr></thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td class="font-mono text-xs text-slate-500">{{ item.code }}</td>
              <td class="font-medium text-slate-800">{{ item.name }}</td>
              <td class="text-right">{{ item.qty }} {{ item.unit }}</td>
              <td class="text-right">{{ rupiah(item.unitPrice) }}</td>
              <td class="text-right">{{ rupiah(item.subtotal) }}</td>
              <td class="text-right">{{ itemStock(item) }}</td>
              <td class="text-right">
                <button v-if="can('item.manage')" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapusItem(item)">Hapus</button>
              </td>
            </tr>
            <tr v-if="!items.length"><td colspan="7" class="py-10 text-center text-slate-400">Belum ada barang pada invoice ini.</td></tr>
          </tbody>
          <tfoot v-if="items.length">
            <tr><td colspan="4" class="text-right">Total nilai barang</td><td class="text-right">{{ rupiah(itemTotal) }}</td><td colspan="2"></td></tr>
          </tfoot>
        </table>
      </div>
    </div>

    <div class="mt-6 card">
      <div class="border-b border-slate-200 px-5 py-4"><h2 class="text-sm font-semibold text-slate-800">Riwayat Pembayaran</h2></div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Tanggal</th><th>Metode</th><th>Catatan</th><th class="text-right">Jumlah</th><th></th></tr></thead>
          <tbody>
            <tr v-for="p in payments" :key="p.id">
              <td>{{ tanggal(p.paidAt) }}</td>
              <td class="capitalize">{{ p.method }}</td>
              <td class="text-slate-500">{{ p.note || '-' }}</td>
              <td class="text-right font-medium">{{ rupiah(p.amount) }}</td>
              <td class="text-right">
                <button v-if="can('purchase.payment.record')" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapusPayment(p)">Hapus</button>
              </td>
            </tr>
            <tr v-if="!payments.length"><td colspan="5" class="py-10 text-center text-slate-400">Belum ada pembayaran.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <AppModal v-model="payOpen" title="Catat Pembayaran Hutang" size="sm">
      <form id="pay-form" class="space-y-4" @submit.prevent="submitPay">
        <div>
          <label class="label">Tanggal Bayar</label>
          <input v-model="payForm.paidAt" class="input" type="date" />
        </div>
        <div>
          <label class="label">Jumlah (maks. {{ rupiah(summary.outstanding) }})</label>
          <input v-model.number="payForm.amount" class="input" type="number" min="0" step="1" />
        </div>
        <div>
          <label class="label">Metode</label>
          <select v-model="payForm.method" class="input">
            <option value="transfer">Transfer</option>
            <option value="cash">Cash</option>
            <option value="giro">Giro</option>
          </select>
        </div>
        <div>
          <label class="label">Catatan</label>
          <input v-model.trim="payForm.note" class="input" placeholder="DP 30%, cicilan ke-2, dll" />
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="payOpen = false">Batal</button>
        <button class="btn-primary" type="submit" form="pay-form">Simpan</button>
      </template>
    </AppModal>

    <AppModal v-model="itemOpen" title="Tambah Barang ke Invoice" size="sm">
      <form id="item-form" class="space-y-4" @submit.prevent="submitItem">
        <div>
          <label class="label">Nama Barang</label>
          <input v-model.trim="itemForm.name" class="input" />
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="label">Qty</label>
            <input v-model.number="itemForm.qty" class="input" type="number" min="0" step="1" />
          </div>
          <div>
            <label class="label">Satuan</label>
            <input v-model.trim="itemForm.unit" class="input" />
          </div>
        </div>
        <div>
          <label class="label">Harga Satuan (manual)</label>
          <input v-model.number="itemForm.unitPrice" class="input" type="number" min="0" step="1" />
        </div>
        <p class="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Subtotal: <span class="font-semibold">{{ rupiah(Number(itemForm.qty || 0) * Number(itemForm.unitPrice || 0)) }}</span>
        </p>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="itemOpen = false">Batal</button>
        <button class="btn-primary" type="submit" form="item-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
