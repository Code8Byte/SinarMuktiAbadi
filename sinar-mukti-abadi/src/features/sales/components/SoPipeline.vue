<script setup>
import { computed } from 'vue'
import { soBilling, soProgress } from '@/services/sales'
import { features } from '@/config/company'
import { toneClass } from '@/shared/utils/tone'
import { rupiah, tanggal } from '@/shared/utils/format'

// Tampilan murni: tidak ada emit, tidak ada logika pemilihan invoice.
// Semua keadaan dihitung dari soBilling() dan soProgress() yang sudah ada.
const props = defineProps({ so: { type: Object, required: true } })

const billing = computed(() => soBilling(props.so))
const progress = computed(() => soProgress(props.so))

const ALASAN_CLOSE = features.ppn
  ? 'SO jadi Close setelah semua barang terkirim dan SO ditandai Sudah Faktur. Pembayaran punya status sendiri dan boleh menyusul.'
  : 'SO jadi Close setelah semua barang terkirim dan semua surat jalan sudah dibuat nota. Pembayaran punya status sendiri dan boleh menyusul.'

const tahap = computed(() => {
  const b = billing.value
  const p = progress.value
  const adaTerkirim = p.done > 0
  const adaMasukUang = b.ditagih > 0 && b.sisa < b.ditagih

  return [
    { label: 'Dibuat', keadaan: 'selesai', ket: tanggal(props.so.orderDate) },
    {
      label: 'Dikirim',
      keadaan: b.terkirim ? 'selesai' : adaTerkirim ? 'jalan' : 'belum',
      ket: b.terkirim ? 'lengkap' : `${p.done} dr ${p.total}`,
    },
    {
      label: 'Diinvoice',
      keadaan: b.tertagih ? 'selesai' : b.invoiceCount ? 'jalan' : 'belum',
      ket: b.invoiceCount ? `${b.invoiceCount} invoice` : 'belum',
    },
    {
      label: 'Close',
      keadaan: props.so.status === 'close' ? 'selesai' : 'belum',
      ket: props.so.status === 'close' ? 'selesai' : 'belum',
      title: ALASAN_CLOSE,
    },
    {
      label: 'Dibayar',
      keadaan: b.invoiceCount && b.sisa <= 0 ? 'selesai' : adaMasukUang ? 'jalan' : 'belum',
      ket: b.invoiceCount ? (b.sisa > 0 ? 'sisa ' + rupiah(b.sisa) : 'lunas') : '—',
    },
  ]
})

const TONE = { selesai: 'selesai', jalan: 'jalan', belum: 'netral' }
const IKON = { selesai: '✔', jalan: '◐', belum: '○' }
</script>

<template>
  <div v-if="so.status === 'cancel'" class="panel-tone tone-rose px-5 py-4 pl-6">
    <p class="chip-tone tone-rose">Dibatalkan</p>
    <p class="mt-2 text-sm text-slate-600">Sales Order ini dibatalkan, jadi tidak ada tahapan yang berjalan.</p>
  </div>

  <div v-else class="panel-tone tone-brand px-5 py-4 pl-6">
    <ol class="flex flex-wrap items-stretch gap-y-3">
      <li v-for="(t, idx) in tahap" :key="t.label" class="flex min-w-[8.5rem] flex-1 items-center gap-2">
        <div class="flex min-w-0 flex-col items-start gap-1">
          <span class="chip-tone" :class="toneClass(TONE[t.keadaan])" :title="t.title">
            <span aria-hidden="true">{{ IKON[t.keadaan] }}</span>
            {{ idx + 1 }}. {{ t.label }}
          </span>
          <span class="truncate pl-1 text-xs text-slate-500">{{ t.ket }}</span>
        </div>
        <div
          v-if="idx < tahap.length - 1"
          class="mb-4 hidden h-px flex-1 sm:block"
          :class="tahap[idx + 1].keadaan === 'belum' ? 'bg-slate-200' : 'bg-brand-300'"
          aria-hidden="true"
        />
      </li>
    </ol>
  </div>
</template>
