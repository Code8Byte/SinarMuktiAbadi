<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { db, insert, update, remove } from '@/services/db'
import { cashAccountOf } from '@/services/rekap'
import { features } from '@/config/company'
import { rupiah } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

// Ikut sheet KODE PEN di Excel customer: kode, nama kas/bank, type, total.
const toast = useToast()
const open = ref(false)
const editingId = ref(null)
const form = ref({})

const total = (list, a) => list.filter((p) => cashAccountOf(p)?.id === a.id).reduce((s, p) => s + Number(p.amount || 0), 0)
const rows = computed(() => db.cashAccounts.map((a) => ({ ...a, masuk: total(db.receivablePayments, a), keluar: total(db.purchasePayments, a) })))
const dipakai = (a) => [...db.receivablePayments, ...db.purchasePayments].some((p) => p.cashAccountId === a.id)

function create() {
  editingId.value = null
  form.value = { code: '', name: '', type: '' }
  open.value = true
}
function edit(a) {
  editingId.value = a.id
  form.value = { code: a.code, name: a.name, type: a.type }
  open.value = true
}
function submit() {
  const f = { code: form.value.code.trim().toUpperCase(), name: form.value.name.trim(), type: form.value.type.trim().toUpperCase() }
  if (!f.code || !f.name) return toast.error('Kode dan nama wajib diisi.')
  if (db.cashAccounts.some((a) => a.code === f.code && a.id !== editingId.value)) return toast.error('Kode sudah dipakai.')
  editingId.value ? update('cashAccounts', editingId.value, f) : insert('cashAccounts', f)
  toast.success('Kas & bank disimpan.')
  open.value = false
}
async function hapus(a) {
  if (dipakai(a)) return toast.error('Sudah dipakai di pembayaran, tidak bisa dihapus. Ubah namanya saja.')
  if (!(await konfirmasi(`Hapus "${a.name}"?`))) return
  remove('cashAccounts', a.id)
}
</script>

<template>
  <div>
    <PageHeader title="Kas & Bank">
      <template #actions><button class="btn-primary" @click="create">+ Tambah Kas / Bank</button></template>
    </PageHeader>
    <div class="card table-wrap">
      <table class="tbl">
        <thead><tr><th>Kode</th><th>Cash dan Bank</th><th>Type</th><th class="text-right">Total Penerimaan</th><th v-if="features.purchasing" class="text-right">Total Pengeluaran</th><th></th></tr></thead>
        <tbody>
          <tr v-for="a in rows" :key="a.id">
            <td class="font-mono text-xs">{{ a.code }}</td>
            <td class="font-medium">{{ a.name }}</td>
            <td>{{ a.type || '-' }}</td>
            <td class="text-right">{{ rupiah(a.masuk) }}</td>
            <td v-if="features.purchasing" class="text-right">{{ rupiah(a.keluar) }}</td>
            <td class="text-right">
              <button class="btn-ghost btn-sm" @click="edit(a)">Ubah</button>
              <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(a)">Hapus</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AppModal v-model="open" :title="editingId ? 'Ubah Kas / Bank' : 'Tambah Kas / Bank'" size="sm">
      <form id="kas-form" class="space-y-4" @submit.prevent="submit">
        <div><label class="label">Kode</label><input v-model="form.code" class="input" placeholder="BRIA-001" /></div>
        <div><label class="label">Nama</label><input v-model="form.name" class="input" placeholder="Transfer Bank BRI" /></div>
        <div><label class="label">Type</label><input v-model="form.type" class="input" placeholder="BRI-A" /></div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="open = false">Batal</button>
        <button class="btn-primary" type="submit" form="kas-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
