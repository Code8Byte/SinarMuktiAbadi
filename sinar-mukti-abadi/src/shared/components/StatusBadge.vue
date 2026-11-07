<script setup>
import { computed } from 'vue'

const props = defineProps({
  status: { type: String, default: '' },
  label: { type: String, default: '' },
})

const MAP = {
  lunas: ['Lunas', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
  dp: ['DP / Sebagian', 'bg-amber-50 text-amber-700 ring-amber-200'],
  belum: ['Belum Lunas', 'bg-rose-50 text-rose-700 ring-rose-200'],
  open: ['Open', 'bg-brand-50 text-brand-700 ring-brand-200'],
  close: ['Close', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
  cancel: ['Cancel', 'bg-slate-100 text-slate-600 ring-slate-200'],
  cash: ['Cash', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
  tempo: ['Tempo', 'bg-brand-50 text-brand-700 ring-brand-200'],
  sudah: ['Sudah Faktur', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
  belum_faktur: ['Belum Faktur', 'bg-amber-50 text-amber-700 ring-amber-200'],
  tanpa: ['Tanpa Faktur', 'bg-slate-100 text-slate-600 ring-slate-200'],
  jatuh_tempo: ['Jatuh Tempo', 'bg-rose-50 text-rose-700 ring-rose-200'],
}

const resolved = computed(() => MAP[props.status] || [props.status || '-', 'bg-slate-100 text-slate-600 ring-slate-200'])
</script>

<template>
  <span
    class="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset"
    :class="resolved[1]"
  >
    {{ label || resolved[0] }}
  </span>
</template>
