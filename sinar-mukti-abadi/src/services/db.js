import { reactive, watch } from 'vue'
import { company } from '@/config/company'
import { buildSeed } from './seed'
import { pushToast } from '@/shared/composables/useToast'

const STORAGE_KEY = `erp.${company.code}.v5`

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
  'cashAccounts',
  'counters',
]

function emptyState() {
  const s = {}
  COLLECTIONS.forEach((c) => { s[c] = c === 'counters' ? {} : [] })
  return s
}

// Di browser data tinggal di MySQL lewat api/index.php. Di Node (selfcheck) data
// hanya di memori dari buildSeed, tanpa jaringan.
const REMOTE = typeof window !== 'undefined'
const API = '/api/index.php?r='

export const db = reactive(REMOTE ? emptyState() : { ...emptyState(), ...buildSeed() })

export async function api(route, body) {
  const res = await fetch(API + route, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({ message: 'Server tidak menjawab dengan benar.' }))
  if (!res.ok) throw Object.assign(new Error(data.message || 'Gagal menghubungi server.'), { status: res.status })
  return data
}

/* ---------- Sinkron ke MySQL ----------
   Logika bisnis tetap di browser (services/*). Setiap kali `db` berubah, baris yang
   berbeda dari yang terakhir tersimpan dikirim ke server. Perubahan langsung di
   dalam baris (mis. qtyDelivered) ikut terdeteksi karena yang dibandingkan isinya. */
const ROW_COLLS = COLLECTIONS.filter((c) => c !== 'counters')
let tersimpan = {} // { koleksi: Map(id -> json) }
let tersimpanCounters = '{}'
let memuat = false
let mengirim = null
let pending = false

const json = (coll, row) => {
  if (coll !== 'users') return JSON.stringify(row)
  const { password, ...rest } = row // password tidak pernah kembali dari server
  return JSON.stringify(rest)
}

function rekamSemua() {
  tersimpan = {}
  ROW_COLLS.forEach((c) => { tersimpan[c] = new Map(db[c].map((r) => [r.id, json(c, r)])) })
  tersimpanCounters = JSON.stringify(db.counters)
}

function bedanya() {
  const changes = {}
  let ada = false
  ROW_COLLS.forEach((c) => {
    const lama = tersimpan[c] || new Map()
    const upsert = db[c].filter((r) => lama.get(r.id) !== json(c, r) || (c === 'users' && r.password))
    const ids = new Set(db[c].map((r) => r.id))
    const del = [...lama.keys()].filter((id) => !ids.has(id))
    if (upsert.length || del.length) {
      changes[c] = { upsert: JSON.parse(JSON.stringify(upsert)), delete: del }
      ada = true
    }
  })
  const counters = JSON.stringify(db.counters)
  return { ada: ada || counters !== tersimpanCounters, changes, counters }
}

export function adaBelumTersimpan() {
  return pending || Boolean(mengirim) || bedanya().ada
}

async function kirim() {
  if (mengirim) { pending = true; return }
  const { ada, changes, counters } = bedanya()
  if (!ada) return
  mengirim = api('sync', { changes, counters: counters !== tersimpanCounters ? JSON.parse(counters) : null })
  try {
    await mengirim
    Object.entries(changes).forEach(([c, { upsert, delete: del }]) => {
      upsert.forEach((r) => tersimpan[c].set(r.id, json(c, r)))
      del.forEach((id) => tersimpan[c].delete(id))
    })
    tersimpanCounters = counters
    // Kata sandi sudah di-hash server; jangan disimpan di memori browser.
    db.users.forEach((u) => { if (u.password) delete u.password })
  } catch (e) {
    pushToast(`Perubahan BELUM tersimpan ke server: ${e.message}`, 'error')
  } finally {
    mengirim = null
    if (pending) { pending = false; kirim() }
  }
}

let timer = null
if (REMOTE) {
  watch(db, () => {
    if (memuat) return
    clearTimeout(timer)
    timer = setTimeout(kirim, 300)
  }, { deep: true })
  window.addEventListener('beforeunload', (e) => {
    if (adaBelumTersimpan()) { e.preventDefault(); e.returnValue = '' }
  })
}

export async function muatDariServer() {
  const data = await api('data')
  memuat = true
  COLLECTIONS.forEach((c) => { db[c] = data[c] ?? (c === 'counters' ? {} : []) })
  rekamSemua()
  memuat = false
}

export function kosongkan() {
  memuat = true
  COLLECTIONS.forEach((c) => { db[c] = c === 'counters' ? {} : [] })
  rekamSemua()
  memuat = false
}

// Data lama yang dulu tersimpan di browser ini (sebelum pindah ke MySQL).
export function dataBrowserLama() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw || localStorage.getItem(STORAGE_KEY + '.dipindah')) return null
    const d = JSON.parse(raw)
    return d.salesOrders?.length || d.customers?.length ? d : null
  } catch { return null }
}

// Kirim data lama ke server. Akun yang sedang dipakai tidak ditimpa.
export async function pindahkanDataLama(lama, userIdAktif) {
  COLLECTIONS.forEach((c) => {
    if (c === 'counters') db.counters = { ...db.counters, ...(lama.counters || {}) }
    else if (c === 'users') (lama.users || []).filter((u) => u.id !== userIdAktif && !db.users.some((x) => x.id === u.id)).forEach((u) => db.users.push(u))
    else if (c === 'cashAccounts') (lama.cashAccounts || []).filter((a) => !db.cashAccounts.some((x) => x.id === a.id)).forEach((a) => db.cashAccounts.push(a))
    else db[c] = lama[c] || []
  })
  clearTimeout(timer)
  await kirim()
  if (!bedanya().ada) localStorage.setItem(STORAGE_KEY + '.dipindah', new Date().toISOString())
}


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
