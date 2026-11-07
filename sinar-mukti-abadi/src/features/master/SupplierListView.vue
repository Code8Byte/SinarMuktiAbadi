<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import AppModal from '@/shared/components/AppModal.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import { db } from '@/services/db'
import { saveSupplier, deleteSupplier } from '@/services/purchasing'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()
const open = ref(false)
const editingId = ref(null)
const form = ref(blank())

function blank() {
  return { name: '', address: '', phone: '', pic: '' }
}

const columns = [
  { key: 'code', label: 'Kode' },
  { key: 'name', label: 'Nama Supplier' },
  { key: 'pic', label: 'PIC' },
  { key: 'phone', label: 'Telepon' },
  { key: 'address', label: 'Alamat' },
  { key: 'aksi', label: '' },
]

const rows = computed(() => db.suppliers)

function create() {
  editingId.value = null
  form.value = blank()
  open.value = true
}

function edit(row) {
  editingId.value = row.id
  form.value = { name: row.name, address: row.address, phone: row.phone, pic: row.pic || '' }
  open.value = true
}

function submit() {
  if (!form.value.name.trim()) {
    toast.error('Nama supplier wajib diisi.')
    return
  }
  saveSupplier({ ...form.value }, editingId.value)
  toast.success(editingId.value ? 'Supplier diperbarui.' : 'Supplier ditambahkan.')
  open.value = false
}

function hapus(row) {
  if (!confirm(`Hapus supplier "${row.name}"?`)) return
  const res = deleteSupplier(row.id)
  res.ok ? toast.success('Supplier dihapus.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Master Supplier" subtitle="Data supplier untuk invoice pembelian.">
      <template #actions>
        <button class="btn-primary" @click="create">Tambah Supplier</button>
      </template>
    </PageHeader>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari supplier..." empty-text="Belum ada supplier.">
      <template #cell-code="{ row }"><span class="font-mono text-xs text-slate-500">{{ row.code }}</span></template>
      <template #cell-name="{ row }"><span class="font-medium text-slate-800">{{ row.name }}</span></template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end gap-1">
          <button class="btn-ghost btn-sm" @click="edit(row)">Ubah</button>
          <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(row)">Hapus</button>
        </div>
      </template>
    </DataTable>

    <AppModal v-model="open" :title="editingId ? 'Ubah Supplier' : 'Tambah Supplier'">
      <form id="supplier-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="submit">
        <div class="sm:col-span-2">
          <label class="label">Nama Supplier</label>
          <input v-model.trim="form.name" class="input" placeholder="PT Baja Nusantara" />
        </div>
        <div>
          <label class="label">PIC</label>
          <input v-model.trim="form.pic" class="input" />
        </div>
        <div>
          <label class="label">Telepon</label>
          <input v-model.trim="form.phone" class="input" />
        </div>
        <div class="sm:col-span-2">
          <label class="label">Alamat</label>
          <textarea v-model.trim="form.address" class="input" rows="2" />
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="open = false">Batal</button>
        <button class="btn-primary" type="submit" form="supplier-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
