<script setup>
import AppModal from './AppModal.vue'
import { dialog, jawabKonfirmasi } from '@/shared/composables/useToast'
</script>

<template>
  <AppModal :model-value="dialog.open" title="Konfirmasi" size="sm" @update:model-value="jawabKonfirmasi(false)">
    <p class="text-sm text-slate-700">{{ dialog.message }}</p>
    <template #footer>
      <button class="btn-secondary" @click="jawabKonfirmasi(false)">Batal</button>
      <button class="btn-primary" @click="jawabKonfirmasi(true)">Ya, lanjutkan</button>
    </template>
  </AppModal>
</template>
