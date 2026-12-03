<script setup>
import { computed } from 'vue'
import { rupiah } from '@/shared/utils/format'
import { db } from '@/services/db'

const props = defineProps({ modelValue: { type: Array, required: true } })
const emit = defineEmits(['update:modelValue'])

const lines = computed(() => props.modelValue)

function addLine() {
  emit('update:modelValue', [...lines.value, { itemId: null, description: '', unit: 'unit', qty: 1, unitPrice: 0, unitCost: 0, qtyDelivered: 0 }])
}

function removeLine(idx) {
  const next = [...lines.value]
  next.splice(idx, 1)
  emit('update:modelValue', next)
}

// Riwayat deskripsi: pemakaian terbaru per deskripsi (SO terbaru dulu, hit pertama menang).
const riwayat = computed(() => {
  const m = new Map()
  ;[...db.salesOrders]
    .sort((a, b) => String(b.orderDate).localeCompare(String(a.orderDate)) || b.id - a.id)
    .forEach((so) => (so.lines || []).forEach((l) => {
      const k = (l.description || '').trim().toLowerCase()
      if (k && !m.has(k)) m.set(k, l)
    }))
  return m
})

function isiDariRiwayat(line) {
  const r = riwayat.value.get((line.description || '').trim().toLowerCase())
  if (r) Object.assign(line, { unit: r.unit, unitCost: r.unitCost, unitPrice: r.unitPrice })
}

const total = computed(() => lines.value.reduce((a, l) => a + Number(l.qty || 0) * Number(l.unitPrice || 0), 0))
</script>

<template>
  <div class="card">
    <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
      <div>
        <h2 class="text-sm font-semibold text-slate-800">2 · Barang / Pekerjaan yang dipesan</h2>
        <p class="text-xs text-slate-500">Diketik manual sesuai SO yang masuk dari customer.</p>
      </div>
      <button type="button" class="btn-secondary btn-sm" @click="addLine">+ Tambah baris</button>
    </div>
    <div class="table-wrap">
      <table class="tbl">
        <thead><tr><th class="w-10">#</th><th>Deskripsi</th><th class="w-24">Qty</th><th class="w-24">Satuan</th><th class="w-36">Harga Modal</th><th class="w-36">Harga Jual</th><th class="text-right">Subtotal</th><th class="w-10"></th></tr></thead>
        <tbody>
          <tr v-for="(line, idx) in lines" :key="idx">
            <td class="text-slate-400">{{ idx + 1 }}</td>
            <td><input v-model.trim="line.description" class="input" list="riwayat-deskripsi" placeholder="Jasa bubut poros stainless" @change="isiDariRiwayat(line)" /></td>
            <td><input v-model.number="line.qty" class="input" type="number" min="0" step="1" /></td>
            <td><input v-model.trim="line.unit" class="input" /></td>
            <td><input v-model.number="line.unitCost" class="input" type="number" min="0" step="1" /></td>
            <td><input v-model.number="line.unitPrice" class="input" type="number" min="0" step="1" /></td>
            <td class="text-right font-medium">{{ rupiah(Number(line.qty || 0) * Number(line.unitPrice || 0)) }}</td>
            <td class="text-right"><button type="button" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="removeLine(idx)">Hapus</button></td>
          </tr>
          <tr v-if="!lines.length"><td colspan="8" class="py-8 text-center text-slate-400">Belum ada baris.</td></tr>
        </tbody>
        <tfoot v-if="lines.length">
          <tr><td colspan="6" class="text-right">Total</td><td class="text-right">{{ rupiah(total) }}</td><td></td></tr>
        </tfoot>
      </table>
      <datalist id="riwayat-deskripsi"><option v-for="d in riwayat.values()" :key="d.description" :value="d.description" /></datalist>
    </div>
  </div>
</template>
