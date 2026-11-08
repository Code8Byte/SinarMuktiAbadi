import { reactive, watch } from 'vue'
import { company } from '@/config/company'
import { buildSeed } from './seed'
import { pushToast } from '@/shared/composables/useToast'

const STORAGE_KEY = `erp.${company.code}.v4`

const COLLECTIONS = [
  'users',
  'customers',
  'suppliers',
  'purchaseInvoices',
  'items',
  'purchasePayments',
  'salesOrders',
  'deliveryNotes',
  'salesInvoices',
  'receivablePayments',
  'billingLetters',
  'counters',
]

function emptyState() {
  const s = {}
  COLLECTIONS.forEach((c) => { s[c] = c === 'counters' ? {} : [] })
  return s
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return { ...emptyState(), ...parsed }
    }
  } catch (e) {
    console.warn('Gagal membaca data lokal, memakai data awal.', e)
  }
  return { ...emptyState(), ...buildSeed() }
}

export const db = reactive(load())

let gagalSimpanDilaporkan = false

watch(
  db,
  (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
      gagalSimpanDilaporkan = false
    } catch (e) {
      console.warn('Gagal menyimpan data lokal.', e)
      // Kuota localStorage penuh (biasanya karena lampiran gambar). Kalau ini
      // dibiarkan diam, SEMUA input berikutnya hilang tanpa jejak. Diteriakkan
      // sekali saja supaya tidak jadi banjir peringatan tiap perubahan.
      if (!gagalSimpanDilaporkan) {
        gagalSimpanDilaporkan = true
        pushToast(
          'Penyimpanan browser penuh — perubahan TIDAK tersimpan. Hapus beberapa bukti transfer, lalu ulangi.',
          'error',
        )
      }
    }
  },
  { deep: true },
)


export function nextId(collection) {
  const rows = db[collection] || []
  return rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1
}

export function nextCounter(prefix, year = new Date().getFullYear()) {
  const key = `${prefix}-${year}`
  const current = Number(db.counters[key] || 0) + 1
  db.counters[key] = current
  return current
}

export function insert(collection, payload) {
  const row = { id: nextId(collection), createdAt: new Date().toISOString(), ...payload }
  db[collection].push(row)
  return row
}

export function update(collection, id, patch) {
  const row = db[collection].find((r) => r.id === Number(id))
  if (!row) return null
  Object.assign(row, patch)
  return row
}

export function remove(collection, id) {
  const idx = db[collection].findIndex((r) => r.id === Number(id))
  if (idx >= 0) db[collection].splice(idx, 1)
}

export function find(collection, id) {
  return db[collection].find((r) => r.id === Number(id)) || null
}
