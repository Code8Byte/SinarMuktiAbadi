<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import AppModal from '@/shared/components/AppModal.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import { db } from '@/services/db'
import { saveSupplier, deleteSupplier, supplierKenaPpn } from '@/services/purchasing'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()
const open = ref(false)
const editingId = ref(null)
const form = ref(blank())

function blank() {
  return { name: '', address: '', phone: '', pic: '', bankAccount: '', kenaPpn: true }
}

const columns = [
  { key: 'code', label: 'Kode' },
  { key: 'name', label: 'Nama Supplier' },
  { key: 'pic', label: 'PIC' },
  { key: 'phone', label: 'Telepon' },
  { key: 'bankAccount', label: 'Rekening' },
  { key: 'address', label: 'Alamat' },
  { key: 'kenaPpn', label: 'PPN', raw: (r) => (supplierKenaPpn(r) ? 'PPN 11%' : 'Tanpa PPN') },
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
  form.value = { name: row.name, address: row.address, phone: row.phone, pic: row.pic || '', bankAccount: row.bankAccount || '', kenaPpn: supplierKenaPpn(row) }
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

async function hapus(row) {
  if (!(await konfirmasi(`Hapus supplier "${row.name}"?`))) return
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
      <template #cell-kenaPpn="{ row }">
        <StatusBadge :status="supplierKenaPpn(row) ? 'sudah' : 'tanpa'" :label="supplierKenaPpn(row) ? 'PPN 11%' : 'Tanpa PPN'" />
      </template>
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
          <label class="label">Rekening Bank Supplier</label>
          <input v-model.trim="form.bankAccount" class="input" placeholder="BCA 891-504-7978 a.n Eko Setyawan" />
        </div>
        <div class="sm:col-span-2">
          <label class="label">Alamat</label>
          <textarea v-model.trim="form.address" class="input" rows="2" />
        </div>
        <label class="sm:col-span-2 flex items-center gap-2 text-sm">
          <input v-model="form.kenaPpn" type="checkbox" class="h-4 w-4" />
          Kena PPN 11% <span class="text-slate-500">(invoice pembelian dari supplier ini otomatis ditambah PPN)</span>
        </label>
      </form>
      <template #footer>
        <button class="btn-secondary" @click="open = false">Batal</button>
        <button class="btn-primary" type="submit" form="supplier-form">Simpan</button>
      </template>
    </AppModal>
  </div>
</template>
