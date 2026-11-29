<script setup>
import { computed } from 'vue'

const props = defineProps({
  status: { type: String, default: '' },
  label: { type: String, default: '' },
})

const MAP = {
  lunas: ['Lunas', 'bg-olive-50 text-olive-700 ring-olive-300'],
  dp: ['DP / Sebagian', 'bg-accent-50 text-accent-700 ring-accent-300'],
  belum: ['Belum Lunas', 'bg-accent-50 text-accent-700 ring-accent-300'],
  open: ['Open', 'bg-slate-200 text-slate-900 ring-slate-400'],
  close: ['Close', 'bg-olive-50 text-olive-700 ring-olive-300'],
  cancel: ['Cancel', 'bg-slate-100 text-slate-500 ring-slate-300'],
  pending: ['Pending', 'bg-slate-100 text-slate-600 ring-slate-300'],
  belum_bayar: ['Belum Bayar', 'bg-accent-50 text-accent-700 ring-accent-300'],
  sebagian: ['Sebagian', 'bg-accent-50 text-accent-700 ring-accent-300'],
  sudah_dibayar: ['Sudah Dibayar', 'bg-olive-50 text-olive-700 ring-olive-300'],
  cash: ['Cash', 'bg-slate-100 text-slate-700 ring-slate-300'],
  tempo: ['Tempo', 'bg-slate-100 text-slate-700 ring-slate-300'],
  sudah: ['Sudah Faktur', 'bg-olive-50 text-olive-700 ring-olive-300'],
  belum_faktur: ['Belum Faktur', 'bg-accent-50 text-accent-700 ring-accent-300'],
  tanpa: ['Tanpa Faktur', 'bg-slate-100 text-slate-500 ring-slate-300'],
  jatuh_tempo: ['Jatuh Tempo', 'bg-rust-50 text-rust-700 ring-rust-300'],
}

const resolved = computed(() => MAP[props.status] || [props.status || '-', 'bg-slate-100 text-slate-500 ring-slate-300'])
</script>

<template>
  <span
    class="inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset"
    :class="resolved[1]"
  >
    {{ label || resolved[0] }}
  </span>
</template>
