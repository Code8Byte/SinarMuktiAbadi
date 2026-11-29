<script setup>
// Halaman Akun: login di perangkat mana saja, keluarkan dari jarak jauh, ganti kata sandi & username.
import { onMounted, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { api, muatDariServer } from '@/services/db'
import { useAuthStore } from '@/auth/authStore'
import { useToast } from '@/shared/composables/useToast'
import { perangkat } from './perangkat'

const auth = useAuthStore()
const toast = useToast()

const sesi = ref([])
const memuat = ref(true)
async function muatSesi() {
  memuat.value = true
  try { sesi.value = (await api('sessions')).sessions } catch (e) { toast.error(e.message) }
  memuat.value = false
}
onMounted(muatSesi)

const waktu = (iso) => new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

/* Keluarkan perangkat: wajib kata sandi, seperti Google. */
const target = ref(null) // id sesi atau 'others'
const pwKeluar = ref('')
function mintaKeluar(id) { target.value = id; pwKeluar.value = '' }
async function keluarkan() {
  try {
    await api('revoke_session', { id: target.value, password: pwKeluar.value })
    toast.success(target.value === 'others' ? 'Semua perangkat lain sudah dikeluarkan.' : 'Perangkat sudah dikeluarkan.')
    target.value = null
    muatSesi()
  } catch (e) { toast.error(e.message) }
}

const pw = ref({ lama: '', baru: '', ulang: '' })
async function gantiPassword() {
  const f = pw.value
  if (f.baru.length < 8) return toast.error('Kata sandi baru minimal 8 karakter.')
  if (f.baru !== f.ulang) return toast.error('Ulangi kata sandi baru tidak sama.')
  try {
    await api('change_password', { oldPassword: f.lama, newPassword: f.baru })
    toast.success('Kata sandi diganti. Perangkat lain sudah dikeluarkan.')
    pw.value = { lama: '', baru: '', ulang: '' }
    muatSesi()
  } catch (e) { toast.error(e.message) }
}

const un = ref({ username: auth.user?.username || '', password: '' })
async function gantiUsername() {
  try {
    const { user } = await api('change_username', { username: un.value.username.trim(), password: un.value.password })
    auth.user = user
    await muatDariServer() // daftar pengguna di browser ikut memakai username baru
    un.value.password = ''
    toast.success('Username diganti menjadi ' + user.username + '.')
  } catch (e) { toast.error(e.message) }
}
</script>

<template>
  <PageHeader title="Akun Saya" :subtitle="auth.user?.name + ' · ' + auth.roleLabel" />

  <div class="grid gap-6 lg:grid-cols-2">
    <div class="card lg:col-span-2">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 class="text-sm font-semibold text-slate-800">Perangkat yang sedang login</h2>
          <p class="text-xs text-slate-500">Kalau ada yang tidak Anda kenali, keluarkan lalu ganti kata sandi.</p>
        </div>
        <button v-if="sesi.length > 1" class="btn-secondary btn-sm" @click="mintaKeluar('others')">Keluarkan semua perangkat lain</button>
      </div>
      <ul class="divide-y divide-slate-200">
        <li v-for="s in sesi" :key="s.id" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <p class="text-sm font-semibold text-slate-900">
              {{ perangkat(s.userAgent) }}
              <span v-if="s.current" class="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">Perangkat ini</span>
            </p>
            <p class="text-xs text-slate-500">IP {{ s.ip || '-' }} · masuk {{ waktu(s.createdAt) }} · terakhir aktif {{ waktu(s.lastSeen) }}</p>
          </div>
          <button v-if="!s.current" class="btn-secondary btn-sm" @click="mintaKeluar(s.id)">Keluarkan</button>
        </li>
        <li v-if="!memuat && !sesi.length" class="px-5 py-6 text-center text-sm text-slate-400">Tidak ada data login.</li>
      </ul>
    </div>

    <form class="card space-y-3 p-5" @submit.prevent="gantiPassword">
      <h2 class="text-sm font-semibold text-slate-800">Ganti kata sandi</h2>
      <div><label class="label">Kata sandi sekarang</label><input v-model="pw.lama" type="password" class="input" autocomplete="current-password" required /></div>
      <div><label class="label">Kata sandi baru (min. 8 karakter)</label><input v-model="pw.baru" type="password" class="input" autocomplete="new-password" required /></div>
      <div><label class="label">Ulangi kata sandi baru</label><input v-model="pw.ulang" type="password" class="input" autocomplete="new-password" required /></div>
      <button class="btn-primary">Simpan kata sandi</button>
    </form>

    <form class="card space-y-3 p-5" @submit.prevent="gantiUsername">
      <h2 class="text-sm font-semibold text-slate-800">Ganti username</h2>
      <div><label class="label">Username baru</label><input v-model="un.username" class="input" autocomplete="username" required /></div>
      <div><label class="label">Kata sandi (untuk konfirmasi)</label><input v-model="un.password" type="password" class="input" autocomplete="current-password" required /></div>
      <button class="btn-primary">Simpan username</button>
    </form>
  </div>

  <AppModal :model-value="target !== null" title="Konfirmasi kata sandi" size="sm" @update:model-value="target = null">
    <form id="form-keluar" @submit.prevent="keluarkan">
      <p class="mb-3 text-sm text-slate-700">{{ target === 'others' ? 'Semua perangkat lain akan dikeluarkan.' : 'Perangkat ini akan dikeluarkan.' }} Masukkan kata sandi Anda untuk melanjutkan.</p>
      <input v-model="pwKeluar" type="password" class="input" autocomplete="current-password" required autofocus />
    </form>
    <template #footer>
      <button class="btn-secondary" @click="target = null">Batal</button>
      <button class="btn-primary" type="submit" form="form-keluar">Keluarkan</button>
    </template>
  </AppModal>
</template>
