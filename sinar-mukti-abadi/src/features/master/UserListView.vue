<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { db, insert, update, remove } from '@/services/db'
import { ROLES, capabilitiesFor } from '@/auth/permissions'
import { useAuthStore } from '@/auth/authStore'
import { useToast } from '@/shared/composables/useToast'

const auth = useAuthStore()
const toast = useToast()
const open = ref(false)
const editingId = ref(null)
const form = ref(blank())

function blank() {
  return { name: '', email: '', username: '', password: '', role: 'admin', isActive: true }
}

const availableRoles = computed(() =>
  Object.entries(ROLES),
)

const columns = [
  { key: 'name', label: 'Nama' },
  { key: 'username', label: 'Username' },
  { key: 'email', label: 'Email' },
  { key: 'role', label: 'Role', raw: (r) => ROLES[r.role] },
  { key: 'isActive', label: 'Status', raw: (r) => (r.isActive ? 'Aktif' : 'Nonaktif') },
  { key: 'aksi', label: '' },
]

const rows = computed(() => db.users)

function create() {
  editingId.value = null
  form.value = blank()
  open.value = true
}

function edit(row) {
  editingId.value = row.id
  form.value = { name: row.name, email: row.email, username: row.username, password: '', role: row.role, isActive: row.isActive }
  open.value = true
}

function submit() {
  const f = form.value
  // Kata sandi kosong saat mengubah = tetap memakai yang lama.
  if (!f.name.trim() || !f.username.trim() || !f.email.trim() || (!editingId.value && !f.password)) {
    toast.error('Nama, username, email, dan kata sandi wajib diisi.')
    return
  }
  if (f.password && f.password.length < 8) return toast.error('Kata sandi minimal 8 karakter.')
  const dup = db.users.find((u) => u.username.toLowerCase() === f.username.toLowerCase() && u.id !== editingId.value)
  if (dup) {
    toast.error('Username sudah dipakai.')
    return
  }
  const data = { ...f }
  if (!data.password) delete data.password
  if (editingId.value) update('users', editingId.value, data)
  else insert('users', data)
  toast.success(editingId.value ? 'Pengguna diperbarui.' : 'Pengguna ditambahkan.')
  open.value = false
}

function toggleActive(row) {
  if (row.id === auth.user?.id) {
    toast.error('Tidak bisa menonaktifkan akun sendiri.')
    return
  }
  update('users', row.id, { isActive: !row.isActive })
}

async function hapus(row) {
  if (row.id === auth.user?.id) {
    toast.error('Tidak bisa menghapus akun sendiri.')
    return
  }
  if (!(await konfirmasi(`Hapus pengguna "${row.name}"?`))) return
  remove('users', row.id)
  toast.success('Pengguna dihapus.')
}
</script>

<template>
  <div>
    <PageHeader title="Manajemen Pengguna" subtitle="Level akses ditentukan oleh role. Setiap role punya kemampuan berbeda.">
      <template #actions>
        <button class="btn-primary" @click="create">Tambah Pengguna</button>
      </template>
    </PageHeader>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari pengguna...">
      <template #cell-name="{ row }"><span class="font-medium text-slate-800">{{ row.name }}</span></template>
      <template #cell-username="{ row }"><span class="font-mono text-xs text-slate-600">{{ row.username }}</span></template>
      <template #cell-role="{ row }">
        <span class="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{{ ROLES[row.role] }}</span>
      </template>
      <template #cell-isActive="{ row }">
        <button
          class="rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset"
          :class="row.isActive ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-slate-200'"
          @click="toggleActive(row)"
        >
          {{ row.isActive ? 'Aktif' : 'Nonaktif' }}
        </button>
      </template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end gap-1">
          <button class="btn-ghost btn-sm" @click="edit(row)">Ubah</button>
          <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(row)">Hapus</button>
        </div>
      </template>
    </DataTable>

    <div class="mt-6 card-pad">
      <h2 class="text-sm font-semibold text-slate-800">Hak Akses per Role</h2>
      <div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div v-for="[key, label] in availableRoles" :key="key" class="rounded-lg border border-slate-200 p-4">
          <p class="text-sm font-semibold text-slate-700">{{ label }}</p>
          <div class="mt-2 flex flex-wrap gap-1">
            <span v-for="cap in capabilitiesFor(key)" :key="cap" class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">{{ cap }}</span>
          </div>
        </div>
      </div>
    </div>

    <AppModal v-model="open" :title="editingId ? 'Ubah Pengguna' : 'Tambah Pengguna'">
      <form id="user-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="submit">
        <div class="sm:col-span-2">
          <label class="label">Nama Lengkap</label>
          <input v-model.trim="form.name" class="input" />
        </div>
        <div>
          <label class="label">Username</label>
          <input v-model.trim="form.username" class="input" />
        </div>
        <div>
          <label class="label">Email</label>
          <input v-model.trim="form.email" class="input" type="email" />
        </div>
        <div>
          <label class="label">Kata Sandi</label>
          <input v-model="form.password" class="input" type="password" autocomplete="new-password" :placeholder="editingId ? 'kosongkan bila tidak diganti' : ''" />
        </div>
        <div>
          <label class="label">Role</label>
          <select v-model="form.role" class="input">
            <option v-for="[key, label] in availableRoles" :key="key" :value="key">{{ label }}</option>
          </select>
        </div>
        <label class="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2">
          <input v-model="form.isActive" type="checkbox" class="h-4 w-4 rounded border-slate-300" />
          Akun aktif
        </label>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="open = false">Batal</button>
        <button class="btn-primary" type="submit" form="user-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
