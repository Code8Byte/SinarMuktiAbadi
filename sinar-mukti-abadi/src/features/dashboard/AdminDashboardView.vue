<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import WorkCard from './components/WorkCard.vue'
import ReceivablePaymentModal from '@/features/sales/components/ReceivablePaymentModal.vue'
import BillingLetterFormModal from '@/features/sales/components/BillingLetterFormModal.vue'
import { find } from '@/services/db'
import { worklist } from '@/services/worklist'
import { company } from '@/config/company'
import { tanggalPanjang, today } from '@/shared/utils/format'
import { usePermission } from '@/shared/composables/usePermission'

const { can } = usePermission()
const w = computed(() => worklist())

// Urutan kiri-ke-kanan di layar lebar mengikuti alur kerja; saat kolomnya bertumpuk
// di layar sempit, yang paling mendesak naik ke atas. Nama kelas order-* ditulis
// utuh di sini supaya tidak ter-purge Tailwind.
const KOLOM = [
  { key: 'dikirim', label: 'Perlu Dikirim', tone: 'brand', urut: 'order-3 sm:order-1', lihat: 'sales-orders' },
  { key: 'diinvoice', label: 'Perlu Diinvoice', tone: 'brand', urut: 'order-4 sm:order-2', lihat: 'sales-orders' },
  { key: 'ditagih', label: 'Perlu Ditagih', tone: 'amber', urut: 'order-2 sm:order-3', lihat: 'receivables' },
  { key: 'nunggak', label: 'Nunggak', tone: 'rose', urut: 'order-1 sm:order-4', lihat: 'receivables' },
]

const MAKS = 6

const kolom = computed(() =>
  KOLOM.map((k) => {
    const semua = w.value[k.key]
    return { ...k, semua, kartu: semua.slice(0, MAKS), sisa: Math.max(semua.length - MAKS, 0) }
  }),
)

const kosong = computed(() => kolom.value.every((k) => k.semua.length === 0))

function ketSo(c) {
  const bagian = []
  if (c.sisaQty > 0) bagian.push(`sisa ${c.sisaQty} belum dikirim`)
  if (c.sjSiap > 0) bagian.push(`${c.sjSiap} surat jalan siap ditagih`)
  bagian.push(`terkirim ${c.percent}%`)
  return bagian
}

function ketInvoice(c) {
  const bagian = []
  if (c.hariTelat > 0) bagian.push(`telat ${c.hariTelat} hari`)
  else if (c.dueDate) bagian.push(`jatuh tempo ${c.dueDate}`)
  else bagian.push('cash, belum dibayar')
  if (c.sudahDitagihSejak !== null) {
    bagian.push(c.sudahDitagihSejak === 0 ? 'sudah ditagih hari ini' : `sudah ditagih ${c.sudahDitagihSejak} hari lalu`)
  }
  return bagian
}

// Modal butuh baris invoice sebenarnya (perlu customerId dan total),
// bukan kartu papan yang hanya memuat yang ditampilkan.
const payOpen = ref(false)
const suratOpen = ref(false)
const target = ref(null)

function openPay(c) {
  target.value = find('salesInvoices', c.id)
  payOpen.value = true
}

function openSurat(c) {
  target.value = find('salesInvoices', c.id)
  suratOpen.value = true
}
</script>

<template>
  <div>
    <PageHeader title="Apa yang perlu dikerjakan" :subtitle="company.name + ' · ' + tanggalPanjang(today())" />
    <div class="brand-rule mb-5" />

    <div v-if="kosong" class="panel-tone tone-emerald px-6 py-10 pl-7 text-center">
      <p class="text-lg font-semibold text-slate-900">Tidak ada yang perlu dikerjakan</p>
      <p class="mt-1 text-sm text-slate-600">
        Semua barang sudah terkirim, semua surat jalan sudah diinvoice, dan semua invoice sudah dibayar lunas.
      </p>
    </div>

    <div v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <section v-for="k in kolom" :key="k.key" :class="k.urut" class="flex flex-col gap-3">
        <div class="flex items-center justify-between rounded-lg border px-3.5 py-2 tone-head" :class="k.tone === 'brand' ? 'tone-brand' : k.tone === 'amber' ? 'tone-amber' : 'tone-rose'">
          <h2 class="text-sm font-bold uppercase tracking-wide">{{ k.label }}</h2>
          <span class="text-base font-bold">{{ k.semua.length }}</span>
        </div>

        <WorkCard
          v-for="c in k.kartu"
          :key="c.kind + c.id"
          :tone="k.tone"
          :title="c.kind === 'so' ? 'SO ' + c.soNo : c.invoiceNo"
          :subtitle="c.customerName"
          :lines="c.kind === 'so' ? ketSo(c) : ketInvoice(c)"
          :amount="c.kind === 'so' ? c.nilai : c.outstanding"
        >
          <template #actions>
            <RouterLink
              v-if="k.key === 'dikirim' && can('sj.manage')"
              class="btn-secondary btn-sm"
              :to="{ name: 'sales-order-detail', params: { id: c.id }, query: { aksi: 'sj' } }"
            >Buat Surat Jalan</RouterLink>

            <RouterLink
              v-if="k.key === 'diinvoice' && can('invoice.create')"
              class="btn-primary btn-sm"
              :to="{ name: 'sales-order-detail', params: { id: c.id }, query: { aksi: 'nota' } }"
            >Buat Nota</RouterLink>

            <button
              v-if="k.key !== 'dikirim' && k.key !== 'diinvoice' && can('billing.manage')"
              class="btn-secondary btn-sm"
              @click="openSurat(c)"
            >Surat Tagihan</button>

            <button
              v-if="k.key !== 'dikirim' && k.key !== 'diinvoice' && can('receivable.record')"
              class="btn-primary btn-sm"
              @click="openPay(c)"
            >Terima Bayar</button>

            <RouterLink
              v-if="c.kind === 'so'"
              class="btn-ghost btn-sm"
              :to="{ name: 'sales-order-detail', params: { id: c.id } }"
            >Buka</RouterLink>
            <RouterLink
              v-else
              class="btn-ghost btn-sm"
              :to="{ name: 'sales-invoice-detail', params: { id: c.id } }"
            >Buka</RouterLink>
          </template>
        </WorkCard>

        <RouterLink
          v-if="k.sisa"
          class="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-center text-sm font-medium text-slate-600 hover:bg-slate-50"
          :to="{ name: k.lihat }"
        >+{{ k.sisa }} lagi</RouterLink>

        <p v-if="!k.semua.length" class="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400">
          Tidak ada
        </p>
      </section>
    </div>

    <ReceivablePaymentModal v-model="payOpen" :invoice="target" />
    <BillingLetterFormModal v-model="suratOpen" :invoice="target" />
  </div>
</template>
