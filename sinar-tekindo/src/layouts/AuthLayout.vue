<script setup>
import ToastHost from '@/shared/components/ToastHost.vue'
</script>

<template>
  <div class="flex min-h-screen items-center justify-center p-6">
    <RouterView />
    <ToastHost />
  </div>
</template>
