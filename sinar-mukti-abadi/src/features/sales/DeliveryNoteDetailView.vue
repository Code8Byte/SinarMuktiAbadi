<script setup>
import { cetak } from '@/shared/utils/cetak'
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

    <div class="print-area sj-print mx-auto rounded-lg border border-slate-200 bg-white shadow-sm">
      <PrintHeader doc-title="Surat Jalan" />

      <dl class="grid grid-cols-[7rem_1fr_auto] gap-x-1 text-sm">
        <dt>No Surat Jalan</dt><dd>: {{ sj.sjNo }}</dd><dd class="pl-6">Tanggal : {{ tanggalPanjang(sj.deliveredAt) }}</dd>
        <dt>Kepada</dt><dd>: {{ customer?.name }}</dd><dd class="pl-6"><template v-if="sj.penerima || customer?.pic">Up. {{ sj.penerima || customer.pic }}</template></dd>
        <dt>Alamat</dt><dd class="col-span-2">: {{ customer?.address || '-' }}</dd>
        <template v-if="so?.poNo"><dt>No. PO</dt><dd class="col-span-2">: {{ so.poNo }}</dd></template>
      </dl>

      <table class="nota-tbl mt-3 w-full text-sm">
        <thead>
          <tr>
            <th class="w-10 text-center font-semibold">No</th>
            <th class="text-center font-semibold">Nama Barang</th>
            <th class="w-20 text-center font-semibold">Qty</th>
            <th class="w-24 text-center font-semibold">Satuan</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, idx) in lines" :key="idx">
            <td class="text-center">{{ idx + 1 }}</td>
            <td>{{ l.description }}</td>
            <td class="text-center">{{ l.qty }}</td>
            <td class="text-center uppercase">{{ l.unit }}</td>
          </tr>
          <!-- Seperti form kertas: minimal 3 baris, sisanya kosong. -->
          <tr v-for="n in Math.max(0, 3 - lines.length)" :key="'kosong' + n">
            <td>&nbsp;</td><td></td><td></td><td></td>
          </tr>
        </tbody>
      </table>

      <p v-if="sj.note" class="mt-3 text-sm">Catatan: {{ sj.note }}</p>

      <div class="mt-4 grid grid-cols-2 text-center text-sm">
        <div>
          <p>Hormat Kami</p>
          <p class="mt-[4.75rem] font-bold">{{ company.sjSigner || company.signer || '(.....................)' }}</p>
        </div>
        <div>
          <p>Penerima</p>
          <div class="mx-auto mt-[6.45rem] w-40 border-t border-slate-500" />
        </div>
      </div>
    </div>

    <p class="no-print mt-4 text-center text-xs text-slate-400">Nilai pengiriman ini: {{ rupiah(deliveryNoteValue(sj)) }} (tidak dicetak pada surat jalan)</p>
  </div>
</template>
