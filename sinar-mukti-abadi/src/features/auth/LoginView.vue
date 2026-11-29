<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/auth/authStore'
import { company } from '@/config/company'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const form = ref({ identifier: '', password: '' })
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  if (!form.value.identifier || !form.value.password) {
    error.value = 'Silakan isi username dan password terlebih dahulu.'
    return
  }
  loading.value = true
  const result = await auth.login(form.value.identifier, form.value.password)
  loading.value = false
  if (!result.ok) {
    error.value = result.message
    return
  }
  router.push(route.query.redirect || { name: 'dashboard' })
}
</script>

<template>
  <div class="w-full max-w-[420px] rounded-lg border border-slate-200 bg-white px-8 py-9">
    <div class="mb-7 text-center">
      <img src="/logo.png" :alt="company.title" class="mx-auto h-auto w-full max-w-[300px]" />
      <h1 class="sr-only">{{ company.title }}</h1>
      <p class="mt-1 text-sm font-medium text-slate-500">Masuk ke Sistem</p>
    </div>

    <form class="space-y-4" @submit.prevent="submit">
      <div>
        <label class="label" for="identifier">Username</label>
        <input id="identifier" v-model.trim="form.identifier" class="input" autocomplete="username" placeholder="Masukkan username..." autofocus />
      </div>

      <div>
        <label class="label" for="password">Password</label>
        <input id="password" v-model="form.password" class="input" type="password" autocomplete="current-password" placeholder="Masukkan password..." />
      </div>

      <p v-if="error" class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{{ error }}</p>

      <button class="btn-primary w-full py-2.5" type="submit" :disabled="loading">
        {{ loading ? 'Memverifikasi...' : 'Masuk ke Sistem' }}
      </button>
    </form>

    <p class="mt-7 border-t border-slate-200 pt-4 text-center text-xs text-slate-500">
      &copy;{{ new Date().getFullYear() }} {{ company.title }}. All Rights Reserved.
    </p>
  </div>
</template>
