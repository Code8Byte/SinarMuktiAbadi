<script setup>
import { toneClass, TONES } from '@/shared/utils/tone'
import { rupiah } from '@/shared/utils/format'

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  lines: { type: Array, default: () => [] },
  amount: { type: Number, default: 0 },
  tone: { type: String, default: 'netral', validator: (v) => TONES.includes(v) },
})
</script>

<template>
  <!-- Closure: hanya pita kiri yang digambar; permukaan dan bayangan menutup sisanya.
       Connectedness: aksinya di dalam kartu yang sama, dipisah satu garis halus,
       bukan melayang sebagai elemen lepas. -->
  <div class="panel-tone px-4 py-3 pl-5" :class="toneClass(tone)">
    <div class="flex items-baseline justify-between gap-3">
      <p class="font-semibold text-slate-900">{{ title }}</p>
      <p class="shrink-0 text-base font-bold tabular-nums text-slate-900">{{ rupiah(amount) }}</p>
    </div>
    <p v-if="subtitle" class="truncate text-sm text-slate-700">{{ subtitle }}</p>
    <p v-if="lines.length" class="mt-1 text-xs text-slate-500">{{ lines.join(' · ') }}</p>
    <div class="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
      <slot name="actions" />
    </div>
  </div>
</template>
