<script setup>
import { computed, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import SoLineEditorMaster from './components/SoLineEditorMaster.vue'
import SoLineEditorManual from './components/SoLineEditorManual.vue'
import { db, find } from '@/services/db'
import { saveSalesOrder, canCreateSo } from '@/services/sales'
import { features } from '@/config/company'
import { today, rupiah } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const editingId = computed(() => (route.name === 'sales-order-edit' ? Number(route.params.id) : null))
const gate = computed(() => canCreateSo())

const form = ref({ customerId: db.customers[0]?.id || null, orderDate: today(), poNo: '', note: '', lines: [] })

onMounted(() => {
  if (editingId.value) {
    const so = find('salesOrders', editingId.value)
    if (!so) {
      toast.error('Sales Order tidak ditemukan.')
      router.push({ name: 'sales-orders' })
      return
    }
    form.value = {
      customerId: so.customerId,
      orderDate: so.orderDate,
      poNo: so.poNo || '',
      note: so.note || '',
      lines: so.lines.map((l) => ({ ...l })),
    }
  } else if (features.inventoryItems && db.items.length) {
    form.value.lines = [{ itemId: db.items[0].id, description: db.items[0].name, unit: db.items[0].unit, qty: 1, unitPrice: db.items[0].unitPrice, qtyDelivered: 0 }]
  } else if (!features.inventoryItems) {
    form.value.lines = [{ itemId: null, description: '', unit: 'unit', qty: 1, unitPrice: 0, unitCost: 0, qtyDelivered: 0 }]
  }
})

const total = computed(() => form.value.lines.reduce((a, l) => a + Number(l.qty || 0) * Number(l.unitPrice || 0), 0))

function submit() {
  if (!form.value.customerId) return toast.error('Pilih customer terlebih dahulu.')
  const res = saveSalesOrder({ ...form.value, customerId: Number(form.value.customerId) }, editingId.value)
  if (!res.ok) return toast.error(res.message)
  toast.success(editingId.value ? 'Sales Order diperbarui.' : 'Sales Order dibuat.')
  router.push({ name: 'sales-order-detail', params: { id: res.row.id } })
}
</script>

<template>
  <div>
    <PageHeader
      :title="editingId ? 'Ubah Sales Order' : 'Buat Sales Order'"
      :subtitle="features.soLineMode === 'master' ? 'Baris SO wajib dipilih dari master barang.' : 'Baris SO diketik manual sesuai SO customer.'"
    >
      <template #actions>
        <RouterLink class="btn-secondary" :to="{ name: 'sales-orders' }">Batal</RouterLink>
      </template>
    </PageHeader>

    <EmptyState v-if="!gate.ok" title="Belum bisa membuat Sales Order" :description="gate.message">
      <RouterLink class="btn-primary" :to="{ name: 'item-entry' }">Buka Input Barang</RouterLink>
    </EmptyState>

    <EmptyState v-else-if="!db.customers.length" title="Belum ada customer" description="Tambahkan data customer terlebih dahulu.">
      <RouterLink class="btn-primary" :to="{ name: 'customers' }">Tambah Customer</RouterLink>
    </EmptyState>

    <form v-else class="space-y-6" @submit.prevent="submit">
      <div class="card-pad">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label class="label">Customer</label>
            <select v-model="form.customerId" class="input">
              <option v-for="c in db.customers" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Tanggal Order</label>
            <input v-model="form.orderDate" class="input" type="date" />
          </div>
          <div>
            <label class="label">No. PO</label>
            <input v-model.trim="form.poNo" class="input" placeholder="Nomor PO customer" />
          </div>
          <div>
            <label class="label">Catatan</label>
            <input v-model.trim="form.note" class="input" placeholder="Opsional" />
          </div>
        </div>
      </div>

      <SoLineEditorMaster v-if="features.soLineMode === 'master'" v-model="form.lines" />
      <SoLineEditorManual v-else v-model="form.lines" />

      <div class="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-4">
        <p class="text-sm text-slate-500">Nilai Sales Order</p>
        <p class="text-xl font-semibold text-slate-900">{{ rupiah(total) }}</p>
      </div>

      <div class="flex justify-end gap-2">
        <RouterLink class="btn-secondary" :to="{ name: 'sales-orders' }">Batal</RouterLink>
        <button class="btn-primary" type="submit">{{ editingId ? 'Simpan Perubahan' : 'Simpan Sales Order' }}</button>
      </div>
    </form>
  </div>
</template>
