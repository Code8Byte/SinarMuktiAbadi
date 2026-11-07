<script setup>
defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], required: true },
  hint: { type: String, default: '' },
})
</script>

<template>
  <div class="card px-4 py-3.5">
    <p class="text-[13px] text-slate-500">{{ label }}</p>
    <p class="mt-1 text-xl font-bold text-slate-900">{{ value }}</p>
    <p v-if="hint" class="mt-0.5 text-xs text-slate-500">{{ hint }}</p>
  </div>
</template>
