<script setup>
import { useRouter } from 'vue-router'
const router = useRouter()
</script>

<template>
  <div class="flex min-h-[60vh] flex-col items-center justify-center text-center">
    <p class="text-3xl font-bold text-slate-300">403</p>
    <h1 class="mt-4 text-base font-semibold text-slate-800">Akses ditolak</h1>
    <p class="mt-2 max-w-sm text-sm text-slate-500">Role Anda tidak memiliki izin untuk membuka halaman ini. Hubungi administrator bila ini keliru.</p>
    <button class="btn-primary mt-6" @click="router.push({ name: 'dashboard' })">Kembali ke Dashboard</button>
  </div>
</template>
