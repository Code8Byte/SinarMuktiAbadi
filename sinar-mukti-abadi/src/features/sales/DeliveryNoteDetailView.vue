<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import PrintHeader from '@/shared/components/PrintHeader.vue'
import { find } from '@/services/db'
import { company } from '@/config/company'
import { tahapLabel } from '@/services/numbering'
import { customerOf, deliveryNoteValue } from '@/services/sales'
import { rupiah, tanggalPanjang } from '@/shared/utils/format'

const route = useRoute()
const sj = computed(() => find('deliveryNotes', route.params.id))
const so = computed(() => (sj.value ? find('salesOrders', sj.value.salesOrderId) : null))
const customer = computed(() => (so.value ? customerOf(so.value) : null))

function cetak() {
  window.print()
}

// Dibuka dari tombol Cetak di halaman SO: langsung munculkan dialog cetak.
onMounted(() => {
  if (route.query.cetak) setTimeout(cetak, 350)
})

const lines = computed(() =>
  (sj.value?.lines || []).map((l) => {
    const soLine = so.value?.lines.find((x) => x.id === l.salesOrderLineId)
    return { description: soLine?.description || '-', unit: soLine?.unit || '', qty: l.qty, unitPrice: soLine?.unitPrice || 0 }
  }),
)
</script>

<template>
  <div v-if="!sj" class="card-pad text-center text-slate-500">Surat jalan tidak ditemukan.</div>
  <div v-else>
    <div class="no-print">
      <PageHeader :title="sj.sjNo" :subtitle="'Tahap ' + tahapLabel(sj.batchNo) + ' · ' + (customer?.name || '')">
        <template #actions>
          <RouterLink v-if="so" class="btn-secondary" :to="{ name: 'sales-order-detail', params: { id: so.id } }">Kembali ke SO {{ so.soNo }}</RouterLink>
          <RouterLink v-else class="btn-secondary" :to="{ name: 'delivery-notes' }">Kembali</RouterLink>
          <button class="btn-primary" @click="cetak">Cetak</button>
        </template>
      </PageHeader>
    </div>

    <div class="print-area mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
      <PrintHeader doc-title="Surat Jalan" />

      <div class="mt-5 flex justify-between gap-6 text-sm">
        <dl class="grid grid-cols-[7rem_1fr] gap-x-1">
          <dt>No Surat Jalan</dt><dd>: {{ sj.sjNo }}</dd>
          <dt>Kepada</dt><dd>: {{ customer?.name }}</dd>
          <dt>Alamat</dt><dd>: {{ customer?.address || '-' }}</dd>
          <template v-if="so?.poNo"><dt>No. PO</dt><dd>: {{ so.poNo }}</dd></template>
          <template v-if="sj.vehicle"><dt>Kendaraan</dt><dd>: {{ sj.vehicle }}</dd></template>
        </dl>
        <div class="shrink-0">
          <p>Tanggal : {{ tanggalPanjang(sj.deliveredAt) }}</p>
          <p v-if="customer?.pic">Up. {{ customer.pic }}</p>
        </div>
      </div>

      <table class="mt-3 w-full border-collapse border border-slate-800 text-sm">
        <thead>
          <tr>
            <th class="w-10 border border-slate-800 px-2 py-1 text-center font-semibold">No</th>
            <th class="border border-slate-800 px-2 py-1 text-center font-semibold">Nama Barang</th>
            <th class="w-20 border border-slate-800 px-2 py-1 text-center font-semibold">Qty</th>
            <th class="w-24 border border-slate-800 px-2 py-1 text-center font-semibold">Satuan</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, idx) in lines" :key="idx">
            <td class="border border-slate-800 px-2 py-1 text-center">{{ idx + 1 }}</td>
            <td class="border border-slate-800 px-2 py-1">{{ l.description }}</td>
            <td class="border border-slate-800 px-2 py-1 text-center">{{ l.qty }}</td>
            <td class="border border-slate-800 px-2 py-1 text-center uppercase">{{ l.unit }}</td>
          </tr>
        </tbody>
      </table>

      <p v-if="sj.note" class="mt-3 text-sm">Catatan: {{ sj.note }}</p>

      <div class="mt-4 grid grid-cols-2 text-center text-sm">
        <div>
          <p>Hormat Kami</p>
          <p class="mt-16 font-bold">{{ company.signer || '(.....................)' }}</p>
        </div>
        <div>
          <p>Penerima</p>
          <div class="mx-auto mt-[5.2rem] w-40 border-t border-slate-500" />
        </div>
      </div>
    </div>

    <p class="no-print mt-4 text-center text-xs text-slate-400">Nilai pengiriman ini: {{ rupiah(deliveryNoteValue(sj)) }} (tidak dicetak pada surat jalan)</p>
  </div>
</template>
