<script setup>
import { useRouter } from 'vue-router'
const router = useRouter()
</script>

<template>
  <div class="flex min-h-screen flex-col items-center justify-center text-center">
    <p class="text-3xl font-bold text-slate-300">404</p>
    <h1 class="mt-4 text-base font-semibold text-slate-800">Halaman tidak ditemukan</h1>
    <button class="btn-primary mt-6" @click="router.push('/')">Kembali</button>
  </div>
</template>
