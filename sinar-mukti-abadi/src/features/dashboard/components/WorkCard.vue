<script setup>
import { toneClass, TONES } from '@/shared/utils/tone'
import { rupiah } from '@/shared/utils/format'

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  lines: { type: Array, default: () => [] },
  amount: { type: Number, default: 0 },
  tone: { type: String, default: 'slate', validator: (v) => TONES.includes(v) },
})
</script>

<template>
  <div class="panel-tone px-4 py-3 pl-5" :class="toneClass(tone)">
    <p class="font-semibold text-slate-900">{{ title }}</p>
    <p v-if="subtitle" class="truncate text-sm text-slate-600">{{ subtitle }}</p>
    <p v-for="l in lines" :key="l" class="mt-0.5 text-xs text-slate-500">{{ l }}</p>
    <p class="mt-1.5 text-lg font-bold text-slate-900">{{ rupiah(amount) }}</p>
    <div class="mt-2 flex flex-wrap gap-1">
      <slot name="actions" />
    </div>
  </div>
</template>
