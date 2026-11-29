<script setup>
import { toasts } from '@/shared/composables/useToast'
import ConfirmHost from './ConfirmHost.vue'

const TONES = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  error: 'border-rose-200 bg-rose-50 text-rose-800',
  info: 'border-slate-200 bg-white text-slate-700',
}
</script>

<template>
  <div class="no-print pointer-events-none fixed right-4 top-4 z-[60] flex w-80 flex-col gap-2">
    <TransitionGroup
      enter-active-class="transition duration-200" enter-from-class="opacity-0"
      leave-active-class="transition duration-150" leave-to-class="opacity-0"
    >
      <div
        v-for="t in toasts" :key="t.id"
        class="rounded-md border px-3.5 py-2.5 text-sm shadow-md"
        :class="TONES[t.type] || TONES.info"
      >
        {{ t.message }}
      </div>
    </TransitionGroup>
  </div>
  <ConfirmHost />
</template>
