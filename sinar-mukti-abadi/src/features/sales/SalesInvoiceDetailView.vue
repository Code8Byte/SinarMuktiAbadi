<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import PrintHeader from '@/shared/components/PrintHeader.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { find } from '@/services/db'
import { company } from '@/config/company'
import {
  customerOf, salesInvoiceSummary, receivablePaymentsOf,
  recordReceivablePayment, deleteReceivablePayment,
} from '@/services/sales'
import { rupiah, tanggal, tanggalPanjang, today } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'

const route = useRoute()
const toast = useToast()
const { can } = usePermission()

const invoice = computed(() => find('salesInvoices', route.params.id))
const customer = computed(() => (invoice.value ? customerOf(invoice.value) : null))
const so = computed(() => (invoice.value ? find('salesOrders', invoice.value.salesOrderId) : null))
const summary = computed(() => (invoice.value ? salesInvoiceSummary(invoice.value) : null))
const payments = computed(() => (invoice.value ? receivablePaymentsOf(invoice.value.id) : []))

const FAKTUR_LABEL = { sudah: 'Sudah Faktur', belum: 'Belum Faktur', tanpa: 'Tanpa Faktur' }

const lines = computed(() => {
  if (!invoice.value || !so.value) return []
  const map = new Map()
  invoice.value.deliveryNoteIds.forEach((sjId) => {
    const sj = find('deliveryNotes', sjId)
    if (!sj) return
    sj.lines.forEach((l) => {
      const soLine = so.value.lines.find((x) => x.id === l.salesOrderLineId)
      if (!soLine) return
      const prev = map.get(soLine.id) || { description: soLine.description, unit: soLine.unit, unitPrice: soLine.unitPrice, qty: 0 }
      prev.qty += Number(l.qty)
      map.set(soLine.id, prev)
    })
  })
  return [...map.values()]
})

const payOpen = ref(false)
const payForm = ref({ paidAt: today(), amount: 0, method: 'transfer', note: '' })

function openPay() {
  payForm.value = { paidAt: today(), amount: summary.value.outstanding, method: 'transfer', note: '' }
  payOpen.value = true
}

function submitPay() {
  const res = recordReceivablePayment({ ...payForm.value, salesInvoiceId: invoice.value.id, amount: Number(payForm.value.amount) })
  if (!res.ok) return toast.error(res.message)
  toast.success('Pembayaran dicatat.')
  payOpen.value = false
}

function hapusPay(p) {
  if (!confirm('Hapus pembayaran ini?')) return
  deleteReceivablePayment(p.id)
  toast.success('Pembayaran dihapus.')
}

function cetak() {
  window.print()
}
</script>

<template>
  <div v-if="!invoice" class="card-pad text-center text-slate-500">Invoice tidak ditemukan.</div>
  <div v-else>
    <div class="no-print">
      <PageHeader :title="invoice.invoiceNo" :subtitle="customer?.name">
        <template #actions>
          <RouterLink class="btn-secondary" :to="{ name: 'sales-invoices' }">Kembali</RouterLink>
          <button class="btn-secondary" @click="cetak">Cetak</button>
          <button v-if="can('receivable.record')" class="btn-primary" :disabled="summary.outstanding <= 0" @click="openPay">Catat Pembayaran</button>
        </template>
      </PageHeader>
    </div>

    <div class="print-area mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
      <PrintHeader doc-title="Invoice" :doc-number="invoice.invoiceNo" />

      <div class="mt-6 grid grid-cols-2 gap-6 text-sm">
        <div>
          <p><span class="text-slate-500">Kepada:</span> <span class="font-semibold text-slate-900">{{ customer?.name }}</span></p>
          <p><span class="text-slate-500">Alamat:</span> {{ customer?.address || '-' }}</p>
          <p v-if="customer?.npwp && customer.npwp !== '-'"><span class="text-slate-500">NPWP:</span> {{ customer.npwp }}</p>
        </div>
        <div class="text-right">
          <p><span class="text-slate-500">Tanggal:</span> {{ tanggalPanjang(invoice.invoiceDate) }}</p>
          <p><span class="text-slate-500">No. SO:</span> {{ so?.soNo }}</p>
          <p v-if="so?.poNo"><span class="text-slate-500">No. PO:</span> {{ so.poNo }}</p>
          <p><span class="text-slate-500">Pembayaran:</span> {{ invoice.paymentType === 'cash' ? 'Cash' : 'Tempo' }}</p>
          <p v-if="invoice.dueDate"><span class="text-slate-500">Jatuh Tempo:</span> {{ tanggal(invoice.dueDate) }}</p>
          <p><span class="text-slate-500">Faktur:</span> {{ FAKTUR_LABEL[invoice.fakturStatus] }}</p>
        </div>
      </div>

      <table class="mt-6 w-full border-collapse text-sm">
        <thead>
          <tr class="border-y border-slate-300 bg-slate-50">
            <th class="w-10 px-2 py-2 text-left font-semibold">No</th>
            <th class="px-2 py-2 text-left font-semibold">Deskripsi</th>
            <th class="w-24 px-2 py-2 text-right font-semibold">Qty</th>
            <th class="w-32 px-2 py-2 text-right font-semibold">Harga</th>
            <th class="w-36 px-2 py-2 text-right font-semibold">Jumlah</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, idx) in lines" :key="idx" class="border-b border-slate-200">
            <td class="px-2 py-2">{{ idx + 1 }}</td>
            <td class="px-2 py-2">{{ l.description }}</td>
            <td class="px-2 py-2 text-right">{{ l.qty }} {{ l.unit }}</td>
            <td class="px-2 py-2 text-right">{{ rupiah(l.unitPrice) }}</td>
            <td class="px-2 py-2 text-right">{{ rupiah(l.qty * l.unitPrice) }}</td>
          </tr>
        </tbody>
      </table>

      <div class="mt-4 flex justify-end">
        <div class="w-64 space-y-1 text-sm">
          <div class="flex justify-between"><span class="text-slate-500">DPP</span><span>{{ rupiah(invoice.dpp) }}</span></div>
          <div v-if="invoice.ppnEnabled" class="flex justify-between"><span class="text-slate-500">PPN 11%</span><span>{{ rupiah(invoice.ppn) }}</span></div>
          <div class="flex justify-between border-t border-slate-300 pt-1 text-base font-bold"><span>Total</span><span>{{ rupiah(invoice.total) }}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Dibayar</span><span>{{ rupiah(summary.paid) }}</span></div>
          <div class="flex justify-between font-semibold"><span>Sisa Tagihan</span><span>{{ rupiah(summary.outstanding) }}</span></div>
        </div>
      </div>

      <p v-if="invoice.note" class="mt-4 text-sm text-slate-600"><span class="font-medium">Catatan:</span> {{ invoice.note }}</p>

      <div class="mt-12 flex items-start justify-between gap-6 text-sm">
        <div v-if="company.bank">
          <p class="text-slate-500">Pembayaran ke:</p>
          <p>Rekening atas Nama: <span class="font-semibold">{{ company.bank.accountName }}</span></p>
          <p>Nomor Rekening: <span class="font-semibold">{{ company.bank.accountNo }}</span></p>
          <p>Nama Bank: <span class="font-semibold">{{ company.bank.name }}</span></p>
        </div>
        <div class="ml-auto w-56 text-center"><p>Hormat Kami</p><p class="mt-16 font-bold">{{ company.signer || '(.....................)' }}</p></div>
      </div>
    </div>

    <div class="no-print mt-6 card">
      <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">Riwayat Pembayaran</h2>
        <StatusBadge :status="summary.status" />
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Tanggal</th><th>Metode</th><th>Catatan</th><th class="text-right">Jumlah</th><th></th></tr></thead>
          <tbody>
            <tr v-for="p in payments" :key="p.id">
              <td>{{ tanggal(p.paidAt) }}</td>
              <td class="capitalize">{{ p.method }}</td>
              <td class="text-slate-500">{{ p.note || '-' }}</td>
              <td class="text-right font-medium">{{ rupiah(p.amount) }}</td>
              <td class="text-right"><button v-if="can('receivable.record')" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapusPay(p)">Hapus</button></td>
            </tr>
            <tr v-if="!payments.length"><td colspan="5" class="py-10 text-center text-slate-400">Belum ada pembayaran.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <AppModal v-model="payOpen" title="Catat Pembayaran Piutang" size="sm">
      <form id="rp-form" class="space-y-4" @submit.prevent="submitPay">
        <div>
          <label class="label">Tanggal Bayar</label>
          <input v-model="payForm.paidAt" class="input" type="date" />
        </div>
        <div>
          <label class="label">Jumlah (sisa {{ rupiah(summary.outstanding) }})</label>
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
          <input v-model.trim="payForm.note" class="input" placeholder="DP, cicilan ke-2, pelunasan" />
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="payOpen = false">Batal</button>
        <button class="btn-primary" type="submit" form="rp-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
