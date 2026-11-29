<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps({
  columns: { type: Array, required: true },
  rows: { type: Array, default: () => [] },
  searchable: { type: Boolean, default: true },
  searchPlaceholder: { type: String, default: 'Cari...' },
  pageSize: { type: Number, default: 10 },
  emptyText: { type: String, default: 'Belum ada data.' },
  rowKey: { type: String, default: 'id' },
})

// Halaman & kata cari disimpan di URL, jadi tombol Back browser kembali ke halaman yang sama.
const route = useRoute()
const router = useRouter()
const keyword = ref(route.query.q || '')
const page = ref(Number(route.query.page) || 1)
watch([page, keyword], ([p, q]) => {
  router.replace({ query: { ...route.query, page: p > 1 ? p : undefined, q: q || undefined } })
})

const filtered = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k) return props.rows
  return props.rows.filter((row) =>
    props.columns.some((c) => {
      const v = c.raw ? c.raw(row) : row[c.key]
      return String(v ?? '').toLowerCase().includes(k)
    }),
  )
})

const totalPages = computed(() => Math.max(Math.ceil(filtered.value.length / props.pageSize), 1))
const paged = computed(() => {
  const start = (page.value - 1) * props.pageSize
  return filtered.value.slice(start, start + props.pageSize)
})

watch([filtered, totalPages], () => {
  // Data bisa belum termuat: jangan potong halaman dari URL selagi daftar masih kosong.
  if (filtered.value.length && page.value > totalPages.value) page.value = totalPages.value
})

defineExpose({ filtered })
</script>

<template>
  <div class="card">
    <div v-if="searchable || $slots.toolbar" class="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3">
      <div v-if="searchable" class="relative min-w-[220px] flex-1">
        <input v-model="keyword" class="input pl-9" :placeholder="searchPlaceholder" />
        <svg class="pointer-events-none absolute left-3 top-[11px] h-4 w-4 text-slate-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" stroke-linecap="round" />
        </svg>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <slot name="toolbar" />
      </div>
    </div>

    <div class="table-wrap">
      <table class="tbl">
        <thead>
          <tr>
            <th v-for="c in columns" :key="c.key" :class="c.align === 'right' ? 'text-right' : ''">{{ c.label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in paged" :key="row[rowKey]">
            <td v-for="c in columns" :key="c.key" :class="c.align === 'right' ? 'text-right' : ''">
              <slot :name="'cell-' + c.key" :row="row" :value="row[c.key]">
                {{ c.format ? c.format(row[c.key], row) : row[c.key] }}
              </slot>
            </td>
          </tr>
          <tr v-if="!paged.length">
            <td :colspan="columns.length" class="px-4 py-10 text-center text-sm text-slate-400">{{ emptyText }}</td>
          </tr>
        </tbody>
        <tfoot v-if="$slots.footer">
          <slot name="footer" :rows="filtered" />
        </tfoot>
      </table>
    </div>

    <div v-if="filtered.length > pageSize" class="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-500">
      <span>Menampilkan {{ paged.length }} dari {{ filtered.length }} data</span>
      <div class="flex items-center gap-2">
        <button class="btn-secondary btn-sm" :disabled="page === 1" @click="page--">Sebelumnya</button>
        <span class="px-1">{{ page }} / {{ totalPages }}</span>
        <button class="btn-secondary btn-sm" :disabled="page === totalPages" @click="page++">Berikutnya</button>
      </div>
    </div>
  </div>
</template>
