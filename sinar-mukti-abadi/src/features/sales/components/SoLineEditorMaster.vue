<script setup>
import { computed } from 'vue'
import { db, find } from '@/services/db'
import { stokSenama } from '@/services/purchasing'
import { rupiah } from '@/shared/utils/format'
import ItemPicker from './ItemPicker.vue'

const props = defineProps({ modelValue: { type: Array, required: true } })
const emit = defineEmits(['update:modelValue'])

const lines = computed(() => props.modelValue)

function addLine() {
  const item = db.items[0]
  emit('update:modelValue', [...lines.value, {
    itemId: item?.id || null,
    description: item?.name || '',
    unit: item?.unit || '',
    qty: 1,
    unitPrice: item?.unitPrice || 0,
    qtyDelivered: 0,
  }])
}

function removeLine(idx) {
  const next = [...lines.value]
  next.splice(idx, 1)
  emit('update:modelValue', next)
}

function onItemChange(line) {
  const item = find('items', line.itemId)
  if (!item) return
  line.description = item.name
  line.unit = item.unit
  line.unitPrice = item.unitPrice
}

const total = computed(() => lines.value.reduce((a, l) => a + Number(l.qty || 0) * Number(l.unitPrice || 0), 0))
</script>

<template>
  <div class="card">
    <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4">
      <div>
        <h2 class="text-sm font-semibold text-slate-800">2 · Barang</h2>
      </div>
      
    </div>
    <div class="table-wrap overflow-visible"><!-- visible: daftar cari barang tidak terpotong -->
      <table class="tbl align-top">
        <thead><tr><th class="w-10">#</th><th>Barang</th><th class="w-24">Qty</th><th class="w-24">Satuan</th><th class="w-40">Harga Jual</th><th class="text-right">Subtotal</th><th class="w-20"></th></tr></thead>
        <tbody>
          <tr v-for="(line, idx) in lines" :key="idx">
            <td class="text-slate-400">{{ idx + 1 }}</td>
            <td>
              <ItemPicker v-model="line.itemId" @pilih="onItemChange(line)" />
            </td>
            <td><input v-model.number="line.qty" class="input" type="number" min="0" step="1" /><p v-if="find('items', line.itemId) && line.qty > stokSenama(find('items', line.itemId))" class="mt-1 text-xs font-semibold text-rust-700">stok kurang</p></td>
            <td><input v-model.trim="line.unit" class="input" /></td>
            <td><input v-model.number="line.unitPrice" class="input" type="number" min="0" step="1" /><p v-if="find('items', line.itemId)" class="mt-1 text-xs text-slate-500">modal {{ rupiah(find('items', line.itemId).unitPrice) }}</p></td>
            <td class="text-right font-medium">{{ rupiah(Number(line.qty || 0) * Number(line.unitPrice || 0)) }}</td>
            <td class="text-right"><button type="button" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="removeLine(idx)">Hapus</button></td>
          </tr>
          <tr v-if="!lines.length"><td colspan="7" class="py-8 text-center text-slate-400">Belum ada barang.</td></tr>
          <tr><td colspan="7"><button type="button" class="btn-secondary btn-sm" @click="addLine">+ Tambah barang</button></td></tr>
        </tbody>
        <tfoot v-if="lines.length">
          <tr><td colspan="5" class="text-right">Total</td><td class="text-right">{{ rupiah(total) }}</td><td></td></tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>
