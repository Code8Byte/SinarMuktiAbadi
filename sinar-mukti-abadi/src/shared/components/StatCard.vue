<script setup>
import { toneClass, TONES } from '@/shared/utils/tone'

defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], required: true },
  hint: { type: String, default: '' },
  // 'netral' | 'jalan' | 'perhatian' | 'masalah' | 'selesai' — lihat kosakata warna di main.css
  tone: { type: String, default: 'netral', validator: (v) => TONES.includes(v) },
})
</script>

<template>
  <div class="panel-tone px-4 py-3.5 pl-5" :class="toneClass(tone)">
    <p class="text-[13px] text-slate-500">{{ label }}</p>
    <p class="mt-1 text-2xl font-bold text-slate-900">{{ value }}</p>
    <p v-if="hint" class="mt-0.5 text-xs text-slate-500">{{ hint }}</p>
  </div>
</template>
