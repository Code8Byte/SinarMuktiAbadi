<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { cetak } from '@/shared/utils/cetak'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { find } from '@/services/db'
import ReceivablePaymentModal from './components/ReceivablePaymentModal.vue'
import { company } from '@/config/company'
import {
  customerOf, salesInvoiceSummary, receivablePaymentsOf,
  deleteReceivablePayment,
} from '@/services/sales'
import { rupiah, tanggal, tanggalPanjang, terbilang } from '@/shared/utils/format'
const angka = (n) => Number(n || 0).toLocaleString('id-ID') // sample nota: tanpa "Rp"
import { useToast } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'
import { cashAccountLabel } from '@/services/rekap'

const route = useRoute()
const toast = useToast()
const { can } = usePermission()

const invoice = computed(() => find('salesInvoices', route.params.id))
const customer = computed(() => (invoice.value ? customerOf(invoice.value) : null))
const so = computed(() => (invoice.value ? find('salesOrders', invoice.value.salesOrderId) : null))
const summary = computed(() => (invoice.value ? salesInvoiceSummary(invoice.value) : null))
const payments = computed(() => (invoice.value ? receivablePaymentsOf(invoice.value.id) : []))


const lines = computed(() => {
  if (!invoice.value || !so.value) return []
  // Tagihan DP/cicilan terbit dari jadwal, bukan dari surat jalan: tidak ada barang
  // yang bisa dirinci, jadi dicetak sebagai satu baris keterangan.
  if (invoice.value.scheduleKind) {
    return [{
      description: invoice.value.scheduleLabel || 'Tagihan sesuai kesepakatan',
      unit: '', qty: 1, unitPrice: invoice.value.dpp,
    }]
  }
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
const buktiOpen = ref(false)
const buktiUrl = ref('')

function lihatBukti(url) {
  buktiUrl.value = url
  buktiOpen.value = true
}

function openPay() {
  payOpen.value = true
}

async function hapusPay(p) {
  if (!(await konfirmasi('Hapus pembayaran ini?'))) return
  deleteReceivablePayment(p.id)
  toast.success('Pembayaran dihapus.')
}

// Dibuka dari tombol Cetak di halaman SO: langsung munculkan dialog cetak.
onMounted(() => {
  if (route.query.cetak) setTimeout(cetak, 350)
})
</script>

<template>
  <div v-if="!invoice" class="card-pad text-center text-slate-500">Invoice tidak ditemukan.</div>
  <div v-else>
    <div class="no-print">
      <PageHeader :title="invoice.invoiceNo" :subtitle="customer?.name">
        <template #actions>
          <RouterLink v-if="so" class="btn-secondary" :to="{ name: 'sales-order-detail', params: { id: so.id } }">Kembali ke SO {{ so.soNo }}</RouterLink>
          <RouterLink v-else class="btn-secondary" :to="{ name: 'sales-invoices' }">Kembali</RouterLink>
          <button class="btn-secondary" @click="cetak">Cetak</button>
          <button v-if="can('receivable.record')" class="btn-primary" :disabled="summary.outstanding <= 0" @click="openPay">Catat Pembayaran</button>
        </template>
      </PageHeader>
    </div>

    <div class="print-area inv-print mx-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <!-- Tata letak mengikuti SAMPLE NOTA.xls sel per sel. -->
      <div class="flex items-start justify-between">
        <img v-if="company.logo" :src="company.logo" :alt="company.title" class="h-12 w-auto" />
        <p class="mr-10 text-base font-bold">INVOICE</p>
      </div>
      <p class="mt-1">{{ company.address }}</p>

      <!-- Label | ":" | isi. Isi panjang (alamat) membungkus rata di bawah isinya sampai tepi kanan. -->
      <div class="grid grid-cols-[4.5rem_auto_1fr] gap-x-1">
        <span>No Nota</span><span>:</span>
        <span class="flex justify-between gap-4"><span>{{ invoice.invoiceNo }}</span><span v-if="company.npwp && company.npwp !== '-'" class="w-[42%]">NPWP : {{ company.npwp }}</span></span>
        <span>Kepada</span><span>:</span>
        <span class="flex justify-between gap-4"><span>{{ customer?.name }}</span><span v-if="customer?.pic" class="w-[42%]">Up. {{ customer.pic }}</span></span>
        <span>Alamat</span><span>:</span><span>{{ customer?.address || '-' }}</span>
        <span>No. PO</span><span>:</span><span>{{ so?.poNo || '-' }}</span>
      </div>

      <table class="nota-tbl mt-1 w-full">
        <colgroup><col class="w-12" /><col /><col class="w-24" /><col class="w-32" /><col class="w-32" /></colgroup>
        <thead>
          <tr><th>No</th><th>Nama Barang</th><th>Qty</th><th>Satuan (Rp.)</th><th>Jumlah (Rp.)</th></tr>
        </thead>
        <tbody>
          <tr v-for="(l, idx) in lines" :key="idx">
            <td class="text-center">{{ idx + 1 }}</td>
            <td>{{ l.description }}</td>
            <td class="text-center">{{ l.qty }} {{ l.unit }}</td>
            <td class="text-right">{{ angka(l.unitPrice) }}</td>
            <td class="text-right">{{ angka(l.qty * l.unitPrice) }}</td>
          </tr>
          <tr>
            <td colspan="3" class="nota-lepas align-top !pb-0">Terbilang : <b class="italic">{{ terbilang(invoice.total) }}</b></td>
            <th class="text-right">Subtotal</th><th class="text-right">{{ angka(invoice.dpp) }}</th>
          </tr>
          <tr>
            <td colspan="3" :rowspan="invoice.ppnEnabled ? 2 : 1" class="nota-lepas nota-kota align-top !pt-0">{{ company.city }}, {{ tanggalPanjang(invoice.invoiceDate) }}</td>
            <template v-if="invoice.ppnEnabled"><th class="text-right">PPN</th><th class="text-right">{{ angka(invoice.ppn) }}</th></template>
            <template v-else><th class="text-right">Grand Total</th><th class="text-right">{{ angka(invoice.total) }}</th></template>
          </tr>
          <tr v-if="invoice.ppnEnabled">
            <th class="text-right">Grand Total</th><th class="text-right">{{ angka(invoice.total) }}</th>
          </tr>
        </tbody>
      </table>

      <p class="ml-auto mt-1 w-64">No Faktur Pajak :</p>
      <p class="mt-12">{{ company.signer }}</p>
      <p v-if="company.bank" class="mt-1">Bank : {{ company.bank.name }} A/C : {{ company.bank.accountNo }} A/N : {{ company.bank.accountName }}</p>
      <p v-if="invoice.note" class="no-print mt-2">Catatan: {{ invoice.note }}</p>
    </div>

    <div class="no-print mx-auto mt-3 flex justify-end gap-6 text-sm">
      <span>Dibayar: {{ rupiah(summary.paid) }}</span>
      <span class="font-semibold">Sisa Tagihan: {{ rupiah(summary.outstanding) }}</span>
    </div>

    <div class="no-print mt-6 card">
      <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">Riwayat Pembayaran</h2>
        <StatusBadge :status="summary.status" />
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>Tanggal</th><th>Kas / Bank</th><th>Bukti</th><th>Catatan</th><th class="text-right">Jumlah</th><th></th></tr></thead>
          <tbody>
            <tr v-for="p in payments" :key="p.id">
              <td>{{ tanggal(p.paidAt) }}</td>
              <td>{{ cashAccountLabel(p) }}</td>
              <td>
                <button v-if="p.bukti" class="inline-flex items-center gap-1.5" @click="lihatBukti(p.bukti)">
                  <img :src="p.bukti" alt="" class="h-8 w-8 rounded object-cover ring-1 ring-slate-300" />
                  <span class="text-xs font-semibold text-brand-700 underline">Lihat</span>
                </button>
                <span v-else class="text-xs text-slate-400">-</span>
              </td>
              <td class="text-slate-500">{{ p.note || '-' }}</td>
              <td class="text-right font-medium">{{ rupiah(p.amount) }}</td>
              <td class="text-right"><button v-if="can('receivable.record')" class="btn-ghost btn-sm text-rust-700 hover:bg-rust-50" @click="hapusPay(p)">Hapus</button></td>
            </tr>
            <tr v-if="!payments.length"><td colspan="6" class="py-10 text-center text-slate-400">Belum ada pembayaran.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <ReceivablePaymentModal v-model="payOpen" :invoice="invoice" />

    <AppModal v-model="buktiOpen" title="Bukti Transfer" size="lg">
      <img v-if="buktiUrl" :src="buktiUrl" alt="Bukti transfer" class="mx-auto max-h-[60vh] rounded-lg" />
    </AppModal>

  </div>
</template>
