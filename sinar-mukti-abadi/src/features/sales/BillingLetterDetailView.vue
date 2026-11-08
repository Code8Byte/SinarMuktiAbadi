<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import PrintHeader from '@/shared/components/PrintHeader.vue'
import { find } from '@/services/db'
import { company } from '@/config/company'
import { shortNumber } from '@/services/numbering'
import { customerOf } from '@/services/sales'
import { rupiah, tanggal, tanggalPanjang } from '@/shared/utils/format'

const route = useRoute()
const letter = computed(() => find('billingLetters', route.params.id))
const customer = computed(() => (letter.value ? customerOf(letter.value) : null))

function isOverdue(inv) {
  return Boolean(inv.dueDate) && inv.dueDate < letter.value.issuedAt
}

function cetak() {
  window.print()
}

onMounted(() => {
  if (route.query.cetak) setTimeout(cetak, 350)
})

// Satu surat bisa memuat beberapa invoice; pulang ke SO dari invoice pertama.
const soAsal = computed(() => {
  const inv = find('salesInvoices', letter.value?.invoices?.[0]?.salesInvoiceId)
  return inv ? find('salesOrders', inv.salesOrderId) : null
})
</script>

<template>
  <div v-if="!letter" class="card-pad text-center text-slate-500">Surat tagihan tidak ditemukan.</div>
  <div v-else>
    <div class="no-print">
      <PageHeader :title="letter.letterNo" :subtitle="customer?.name">
        <template #actions>
          <RouterLink v-if="soAsal" class="btn-secondary" :to="{ name: 'sales-order-detail', params: { id: soAsal.id } }">Kembali ke SO {{ soAsal.soNo }}</RouterLink>
          <RouterLink v-else class="btn-secondary" :to="{ name: 'billing-letters' }">Kembali</RouterLink>
          <button class="btn-primary" @click="cetak">Cetak</button>
        </template>
      </PageHeader>
    </div>

    <div class="print-area mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
      <PrintHeader />

      <div class="mt-6 flex justify-between gap-6 text-sm">
        <dl class="grid grid-cols-[5rem_1fr] gap-x-1 font-semibold">
          <dt>Perihal</dt><dd>: Surat Penagihan</dd>
          <dt>No</dt><dd>: {{ letter.letterNo }}</dd>
        </dl>
        <p class="shrink-0">{{ company.city ? company.city + ', ' : '' }}{{ tanggalPanjang(letter.issuedAt) }}</p>
      </div>

      <dl class="mt-4 grid grid-cols-[5rem_1fr] gap-x-1 gap-y-1 text-sm">
        <dt>Kepada</dt><dd>: {{ customer?.name }}</dd>
        <dt>Alamat</dt><dd>: {{ customer?.address || '-' }}</dd>
        <template v-if="customer?.pic"><dt>U/P</dt><dd>: {{ customer.pic }}</dd></template>
      </dl>

      <table class="mt-5 w-full border-collapse text-sm">
        <thead>
          <tr class="border-y border-slate-400 bg-slate-100">
            <th class="w-10 px-2 py-1.5 text-center font-semibold">No</th>
            <th class="px-2 py-1.5 text-center font-semibold">No Invoice</th>
            <th class="px-2 py-1.5 text-center font-semibold">Tanggal</th>
            <th class="px-2 py-1.5 text-center font-semibold">Tgl. Jatuh Tempo</th>
            <th class="px-2 py-1.5 text-right font-semibold">Nilai Invoice</th>
            <th class="px-2 py-1.5 text-center font-semibold">Status Invoice</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(inv, idx) in letter.invoices" :key="inv.salesInvoiceId" class="border-b border-slate-200">
            <td class="px-2 py-1.5 text-center">{{ idx + 1 }}</td>
            <td class="px-2 py-1.5 text-center">{{ shortNumber(inv.invoiceNo) }}</td>
            <td class="px-2 py-1.5 text-center">{{ tanggal(inv.invoiceDate) }}</td>
            <td class="px-2 py-1.5 text-center" :class="isOverdue(inv) ? 'text-red-700' : ''">{{ inv.dueDate ? tanggal(inv.dueDate) : '-' }}</td>
            <td class="px-2 py-1.5 text-right">{{ rupiah(inv.total) }}</td>
            <td class="px-2 py-1.5 text-center font-semibold text-red-700">{{ isOverdue(inv) ? 'JATUH TEMPO' : '' }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="border-y border-slate-400 bg-slate-100 font-semibold">
            <td colspan="4" class="px-2 py-1.5 text-center">Total Sisa Hutang</td>
            <td class="px-2 py-1.5 text-right">{{ rupiah(letter.total) }}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>

      <p v-if="letter.note" class="mt-4 text-sm">Catatan: {{ letter.note }}</p>

      <div class="mt-5 text-sm">
        <template v-if="company.bank">
          <p>Pembayaran mohon dapat dikirim/transfer ke :</p>
          <dl class="mt-1 grid grid-cols-[10rem_1fr] gap-x-1 font-semibold">
            <dt class="font-normal">Rekening atas Nama</dt><dd>: {{ company.bank.accountName }}</dd>
            <dt class="font-normal">Nomor Rekening</dt><dd>: {{ company.bank.accountNo }}</dd>
            <dt class="font-normal">Nama Bank</dt><dd>: {{ company.bank.name }}</dd>
          </dl>
        </template>
        <p class="mt-2">Demikian surat penagihan ini kami sampaikan, atas perhatian dan kerjasamanya, kami ucapkan banyak terima kasih.</p>
      </div>

      <div class="mt-6 flex justify-end text-center text-sm">
        <div class="w-56">
          <p class="font-semibold">Hormat Kami</p>
          <p class="mt-16 font-bold">{{ company.signer || '(.....................)' }}</p>
        </div>
      </div>
    </div>

    <p class="no-print mt-4 text-center text-xs text-slate-400">
      Nilai di atas adalah snapshot sisa tagihan pada saat surat dibuat.
    </p>
  </div>
</template>
