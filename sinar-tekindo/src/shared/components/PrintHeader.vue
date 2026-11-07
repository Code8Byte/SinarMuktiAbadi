<script setup>
import { company } from '@/config/company'

defineProps({
  docTitle: { type: String, default: '' },
  docNumber: { type: String, default: '' },
})
</script>

<template>
  <div class="flex items-start justify-between gap-6">
    <div>
      <img v-if="company.logo" :src="company.logo" :alt="company.title" class="h-14 w-auto" />
      <h1 v-else class="text-lg font-bold uppercase tracking-wide text-slate-900">{{ company.name }}</h1>
      <p v-if="company.address" class="mt-1 text-xs leading-relaxed text-slate-600">{{ company.address }}</p>
    </div>
    <div v-if="docTitle" class="text-right">
      <p class="text-base font-bold uppercase tracking-wider text-slate-900">{{ docTitle }}</p>
      <p v-if="docNumber" class="mt-1 font-mono text-xs text-slate-600">{{ docNumber }}</p>
    </div>
  </div>
</template>
