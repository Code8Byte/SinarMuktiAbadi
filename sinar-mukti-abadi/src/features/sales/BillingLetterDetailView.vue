<script setup>
import { cetak } from '@/shared/utils/cetak'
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

onMounted(() => {
  if (route.query.cetak) setTimeout(cetak, 350)
})

// Satu surat bisa memuat beberapa invoice; pulang ke SO dari invoice pertama.
const soAsal = computed(() => {
  const baris = letter.value?.invoices?.find((r) => !r.dibatalkan)
  const inv = find('salesInvoices', baris?.salesInvoiceId)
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

    <div class="print-area mx-auto rounded-lg border border-slate-200 bg-white shadow-sm">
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

      <table class="nota-tbl mt-5 w-full text-sm">
        <thead>
          <tr>
            <th class="w-10 text-center">No</th>
            <th class="text-center">No Invoice</th>
            <th class="text-center">Tanggal</th>
            <th class="text-center">Tgl. Jatuh Tempo</th>
            <th class="text-right">Nilai Invoice</th>
            <th class="text-center">Status Invoice</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(inv, idx) in letter.invoices" :key="inv.salesInvoiceId + '-' + idx" :class="inv.dibatalkan ? 'text-slate-400 line-through' : ''">
            <td class="text-center">{{ idx + 1 }}</td>
            <td class="text-center">{{ shortNumber(inv.invoiceNo) }}</td>
            <td class="text-center">{{ tanggal(inv.invoiceDate) }}</td>
            <td class="text-center" :class="isOverdue(inv) ? 'text-red-700' : ''">{{ inv.dueDate ? tanggal(inv.dueDate) : '-' }}</td>
            <td class="text-right">{{ rupiah(inv.total) }}</td>
            <td class="text-center font-semibold" :class="inv.dibatalkan ? 'text-slate-500 no-underline' : 'text-red-700'">{{ inv.dibatalkan ? 'DIBATALKAN' : isOverdue(inv) ? 'JATUH TEMPO' : '' }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="font-semibold">
            <td colspan="4" class="text-center">Total Sisa Hutang</td>
            <td class="text-right">{{ rupiah(letter.total) }}</td>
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
