<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import AppModal from '@/shared/components/AppModal.vue'
import { db } from '@/services/db'
import { saveCustomer, deleteCustomer } from '@/services/sales'
import { useToast } from '@/shared/composables/useToast'
import { features } from '@/config/company'

const toast = useToast()
const open = ref(false)
const editingId = ref(null)
const form = ref(blank())

function blank() {
  return { name: '', address: '', phone: '', pic: '', npwp: '' }
}

const columns = [
  { key: 'code', label: 'Kode' },
  { key: 'name', label: 'Nama Customer' },
  { key: 'pic', label: 'PIC' },
  { key: 'phone', label: 'Telepon' },
  { key: 'address', label: 'Alamat' },
  ...(features.ppn ? [{ key: 'npwp', label: 'NPWP' }] : []),
  { key: 'aksi', label: '' },
]

const rows = computed(() => db.customers)

function create() {
  editingId.value = null
  form.value = blank()
  open.value = true
}

function edit(row) {
  editingId.value = row.id
  form.value = { name: row.name, address: row.address, phone: row.phone, pic: row.pic || '', npwp: row.npwp || '' }
  open.value = true
}

function submit() {
  if (!form.value.name.trim()) {
    toast.error('Nama customer wajib diisi.')
    return
  }
  saveCustomer({ ...form.value }, editingId.value)
  toast.success(editingId.value ? 'Customer diperbarui.' : 'Customer ditambahkan.')
  open.value = false
}

async function hapus(row) {
  if (!(await konfirmasi(`Hapus customer "${row.name}"?`))) return
  const res = deleteCustomer(row.id)
  res.ok ? toast.success('Customer dihapus.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Master Customer" subtitle="Daftar pelanggan yang memesan.">
      <template #actions>
        <button class="btn-primary" @click="create">Tambah Customer</button>
      </template>
    </PageHeader>

    <DataTable :columns="columns" :rows="rows" search-placeholder="Cari nama, kode, telepon..." empty-text="Belum ada customer.">
      <template #cell-code="{ row }"><span class="font-mono text-xs text-slate-500">{{ row.code }}</span></template>
      <template #cell-name="{ row }"><span class="font-medium text-slate-800">{{ row.name }}</span></template>
      <template #cell-aksi="{ row }">
        <div class="flex justify-end gap-1">
          <button class="btn-ghost btn-sm" @click="edit(row)">Ubah</button>
          <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(row)">Hapus</button>
        </div>
      </template>
    </DataTable>

    <AppModal v-model="open" :title="editingId ? 'Ubah Customer' : 'Tambah Customer'">
      <form id="customer-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="submit">
        <div class="sm:col-span-2">
          <label class="label">Nama Customer</label>
          <input v-model.trim="form.name" class="input" placeholder="PT Maju Bersama" />
        </div>
        <div>
          <label class="label">PIC</label>
          <input v-model.trim="form.pic" class="input" placeholder="Bapak Andi" />
        </div>
        <div>
          <label class="label">Telepon</label>
          <input v-model.trim="form.phone" class="input" placeholder="08123456789" />
        </div>
        <div class="sm:col-span-2">
          <label class="label">Alamat</label>
          <textarea v-model.trim="form.address" class="input" rows="2" />
        </div>
        <div v-if="features.ppn" class="sm:col-span-2">
          <label class="label">NPWP</label>
          <input v-model.trim="form.npwp" class="input" placeholder="00.000.000.0-000.000" />
        </div>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="open = false">Batal</button>
        <button class="btn-primary" type="submit" form="customer-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
