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

const form = ref({
  // Customer sengaja kosong: kalau terisi otomatis, gampang tersimpan ke customer yang salah.
  customerId: null, orderDate: today(), poNo: '', note: '',
  // Kesepakatan bayar disepakati di sini, bukan saat membuat invoice.
  paymentTerm: 'full', tempoDays: 30, cicilanCount: 1, dpAmount: 0,
  lines: [],
})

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
      paymentTerm: so.paymentTerm || 'full',
      tempoDays: so.tempoDays || 30,
      cicilanCount: so.cicilanCount || 1,
      dpAmount: so.dpAmount || 0,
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

const customerName = computed(() => find('customers', form.value.customerId)?.name || '')
const total = computed(() => form.value.lines.reduce((a, l) => a + Number(l.qty || 0) * Number(l.unitPrice || 0), 0))

const TERMS = [
  { key: 'full', label: 'Full Payment', ket: 'Dibayar penuh, tanpa jatuh tempo.' },
  { key: 'tempo', label: 'Tempo', ket: 'Dibayar setelah sejumlah hari, bisa sekali atau bercicilan.' },
  { key: 'dp', label: 'DP + Cicilan', ket: 'Bayar DP dulu, sisanya dicicil sesuai perjanjian.' },
]

// Rincian jadwal ditampilkan sebelum SO disimpan, supaya kesepakatannya kelihatan
// utuh dan tidak baru ketahuan setelah invoice terbit.
const jadwal = computed(() => {
  const f = form.value
  if (f.paymentTerm === 'full') return []
  const kali = Math.max(Number(f.cicilanCount || 1), 1)
  const hari = Number(f.tempoDays || 0)
  const baris = []
  if (f.paymentTerm === 'dp') baris.push({ label: 'DP', nilai: Number(f.dpAmount || 0), hari: 0 })
  const sisa = total.value - (f.paymentTerm === 'dp' ? Number(f.dpAmount || 0) : 0)
  const dasar = Math.floor(sisa / kali)
  for (let i = 0; i < kali; i += 1) {
    baris.push({
      label: kali > 1 ? `Cicilan ${i + 1} / ${kali}` : 'Pelunasan',
      nilai: i === 0 ? dasar + (sisa - dasar * kali) : dasar,
      hari: hari * (i + 1),
    })
  }
  return baris
})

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
    >
      <template #actions>
        <RouterLink class="btn-secondary" :to="editingId ? { name: 'sales-order-detail', params: { id: editingId } } : { name: 'sales-orders' }">← Kembali</RouterLink>
      </template>
    </PageHeader>

    <EmptyState v-if="!gate.ok" title="Belum bisa membuat Sales Order" :description="gate.message">
      <RouterLink class="btn-primary" :to="{ name: 'purchase-invoices' }">Catat Barang lewat Nota Supplier</RouterLink>
    </EmptyState>

    <EmptyState v-else-if="!db.customers.length" title="Belum ada customer" description="Tambahkan data customer terlebih dahulu.">
      <RouterLink class="btn-primary" :to="{ name: 'customers' }">Tambah Customer</RouterLink>
    </EmptyState>

    <form v-else class="space-y-6" @submit.prevent="submit">
      <div class="card-pad">
        <h2 class="mb-3 text-sm font-semibold text-slate-900">1 · Customer & tanggal</h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label class="label">Customer</label>
            <select v-model="form.customerId" class="input" :class="!form.customerId ? 'ring-2 ring-accent-300' : ''">
              <option :value="null" disabled>Pilih customer…</option>
              <option v-for="c in db.customers" :key="c.id" :value="c.id">{{ c.code }} · {{ c.name }}</option>
            </select>
          </div>
          <div>
            <label class="label">Tanggal Order</label>
            <input v-model="form.orderDate" class="input" type="date" />
          </div>
          <div>
            <label class="label">No. PO</label>
            <input v-model.trim="form.poNo" class="input"  />
          </div>
          <div>
            <label class="label">Catatan</label>
            <input v-model.trim="form.note" class="input"  />
          </div>
        </div>
      </div>

      <SoLineEditorMaster v-if="features.soLineMode === 'master'" v-model="form.lines" />
      <SoLineEditorManual v-else v-model="form.lines" />

      <div class="card-pad">
        <h2 class="mb-3 text-sm font-semibold text-slate-900">3 · Cara bayar</h2>


        <div class="grid gap-2 sm:grid-cols-3">
          <label
            v-for="t in TERMS" :key="t.key"
            class="panel-tone cursor-pointer px-4 py-3 pl-5"
            :class="form.paymentTerm === t.key ? 'tone-perhatian ring-2 ring-brand-500' : 'tone-netral'"
          >
            <span class="flex items-center gap-2">
              <input v-model="form.paymentTerm" type="radio" :value="t.key" class="h-4 w-4" />
              <span class="font-semibold text-slate-900">{{ t.label }}</span>
            </span>
          </label>
        </div>

        <div v-if="form.paymentTerm !== 'full'" class="mt-4 grid gap-4 sm:grid-cols-3">
          <div v-if="form.paymentTerm === 'dp'">
            <label class="label">Nominal DP</label>
            <input v-model.number="form.dpAmount" class="input" type="number" min="0" step="1" />
            <p class="mt-1 text-xs text-slate-500">Sebelum PPN, sama seperti harga di baris barang.</p>
          </div>
          <div>
            <label class="label">Jatuh tempo (hari)</label>
            <input v-model.number="form.tempoDays" class="input" type="number" min="1" step="1" />
            <p class="mt-1 text-xs text-slate-500">Jarak antar cicilan kalau lebih dari sekali.</p>
          </div>
          <div>
            <label class="label">Jumlah cicilan</label>
            <input v-model.number="form.cicilanCount" class="input" type="number" min="1" step="1" />
            <p class="mt-1 text-xs text-slate-500">1 berarti sekali bayar.</p>
          </div>
        </div>

        <div v-if="jadwal.length" class="mt-4 overflow-hidden rounded-lg">
          <table class="tbl">
            <thead><tr><th>Jadwal tagihan</th><th>Jatuh tempo</th><th class="text-right">Nilai (sebelum PPN)</th></tr></thead>
            <tbody>
              <tr v-for="(b, i) in jadwal" :key="i">
                <td class="font-medium text-slate-800">{{ b.label }}</td>
                <td>{{ b.hari ? b.hari + ' hari setelah invoice' : 'segera' }}</td>
                <td class="text-right">{{ rupiah(b.nilai) }}</td>
              </tr>
            </tbody>
            <tfoot><tr><td colspan="2" class="text-right">Total</td><td class="text-right">{{ rupiah(jadwal.reduce((a, b) => a + b.nilai, 0)) }}</td></tr></tfoot>
          </table>
        </div>
      </div>

      <!-- Total + simpan selalu terlihat di bawah layar -->
      <div class="sticky bottom-0 z-20 -mx-1 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-300 bg-surface px-5 py-3 shadow-[0_-6px_16px_-10px_rgba(17,17,17,.25)]">
        <div>
          <p v-if="customerName" class="text-xs text-slate-500">{{ customerName }}</p>
          <p class="text-xl font-semibold text-slate-900">{{ rupiah(total) }} <span class="text-xs font-normal text-slate-500">{{ features.ppn ? '+ PPN' : '' }}</span></p>
        </div>
        <div class="flex gap-2">
          <RouterLink class="btn-secondary" :to="editingId ? { name: 'sales-order-detail', params: { id: editingId } } : { name: 'sales-orders' }">Batal</RouterLink>
          <button class="btn-primary" type="submit">{{ editingId ? 'Simpan Perubahan' : 'Simpan Sales Order' }}</button>
        </div>
      </div>
    </form>
  </div>
</template>
