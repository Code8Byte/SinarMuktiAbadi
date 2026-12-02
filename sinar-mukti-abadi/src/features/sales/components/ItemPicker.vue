<script setup>
// Kolom cari barang: ketik, lalu daftar hasil muncul tepat di bawah kolom isian.
import { computed, ref, watch } from 'vue'
import { db, find } from '@/services/db'
import { itemStock, lotSenama, stokSenama } from '@/services/purchasing'

const props = defineProps({ modelValue: { type: Number, default: null } })
const emit = defineEmits(['update:modelValue', 'pilih'])

const label = (item) => (item ? `${item.code} · ${item.name}` : '')
const teks = ref(label(find('items', props.modelValue)))
const buka = ref(false)
watch(() => props.modelValue, (id) => { teks.value = label(find('items', id)) })
const sorot = ref(0)

const hasil = computed(() => {
  const k = teks.value.trim().toLowerCase()
  const cocok = k && k !== label(find('items', props.modelValue)).toLowerCase()
    ? db.items.filter((i) => label(i).toLowerCase().includes(k))
    : db.items
  // Satu baris per nama barang; wakilnya lot tertua yang masih ada stok.
  const perNama = new Map()
  for (const i of cocok) {
    const k = i.name.trim().toLowerCase().replace(/\s+/g, ' ')
    if (!perNama.has(k)) perNama.set(k, lotSenama(i).slice().sort((a, b) => a.id - b.id).find((l) => itemStock(l) > 0) || i)
  }
  return [...perNama.values()].slice(0, 50) // shortcut: maks 50 hasil, ketik lebih spesifik kalau barang sangat banyak
})

function pilih(item) {
  emit('update:modelValue', item.id)
  emit('pilih', item)
  teks.value = label(item)
  buka.value = false
}

function tutup() {
  // Tunda sedikit supaya klik pada hasil sempat terbaca sebelum daftar hilang.
  setTimeout(() => { buka.value = false; teks.value = label(find('items', props.modelValue)) }, 150)
}

function tombol(e) {
  if (e.key === 'ArrowDown') { buka.value = true; sorot.value = Math.min(sorot.value + 1, hasil.value.length - 1); e.preventDefault() }
  else if (e.key === 'ArrowUp') { sorot.value = Math.max(sorot.value - 1, 0); e.preventDefault() }
  else if (e.key === 'Enter' && buka.value && hasil.value[sorot.value]) { pilih(hasil.value[sorot.value]); e.preventDefault() }
  else if (e.key === 'Escape') buka.value = false
}
</script>

<template>
  <div class="relative">
    <input
      v-model="teks" class="input" placeholder="Ketik kode / nama barang…" autocomplete="off"
      role="combobox" :aria-expanded="buka"
      @focus="buka = true; sorot = 0; $event.target.select()" @input="buka = true; sorot = 0" @blur="tutup" @keydown="tombol"
    />
    <ul v-if="buka" role="listbox" class="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-slate-300 bg-white shadow-lg">
      <li
        v-for="(item, i) in hasil" :key="item.id" role="option" :aria-selected="i === sorot"
        class="flex cursor-pointer justify-between gap-3 px-3 py-2 text-sm"
        :class="i === sorot ? 'bg-slate-100' : ''"
        @mousedown.prevent="pilih(item)" @mouseenter="sorot = i"
      >
        <span class="text-slate-900">{{ label(item) }}</span>
        <span class="shrink-0 text-slate-500">sisa {{ stokSenama(item) }} {{ item.unit }}</span>
      </li>
      <li v-if="!hasil.length" class="px-3 py-2 text-sm text-slate-400">Barang tidak ditemukan.</li>
    </ul>
  </div>
</template>
