<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import EmptyState from '@/shared/components/EmptyState.vue'
import { db } from '@/services/db'
import { features } from '@/config/company'
import { customerOf, soTotal, soProgress, cancelSalesOrder, canCreateSo, soPaymentStatus, soLangkah, soBilling } from '@/services/sales'
import { toneClass } from '@/shared/utils/tone'
import { rupiah, tanggal } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'
import { usePermission } from '@/shared/composables/usePermission'

const toast = useToast()
const { can } = usePermission()
const gate = computed(() => canCreateSo())

const all = computed(() =>
  db.salesOrders.map((so) => ({
    ...so,
    customerName: customerOf(so)?.name || '-',
    nilai: soTotal(so),
    progress: soProgress(so).percent,
    bayar: soPaymentStatus(so),
    sisaTagihan: soBilling(so).sisa,
    langkah: soLangkah(so),
  })),
)

// Setiap kotak = satu jenis pekerjaan. Klik kotak untuk menyaring daftar.
const KOTAK = [
  { key: 'barang', label: 'Belum ada barang', ket: 'Isi barang lewat Ubah SO', tone: 'perhatian', cek: (r) => r.langkah === 'barang' },
  { key: 'kirim', label: 'Perlu dikirim', ket: 'Buat surat jalan', tone: 'jalan', cek: (r) => r.langkah === 'kirim' || r.langkah === 'jadwal' },
  { key: 'nota', label: 'Perlu dibuat nota', ket: 'Barang sudah dikirim', tone: 'jalan', cek: (r) => r.langkah === 'nota' },
  { key: 'faktur', label: 'Belum faktur', ket: 'Tandai sudah faktur', tone: 'perhatian', cek: (r) => r.langkah === 'faktur' },
  { key: 'bayar', label: 'Belum dibayar', ket: 'Tunggu / terima bayar', tone: 'perhatian', cek: (r) => r.langkah === 'bayar' },
  { key: 'selesai', label: 'Selesai', ket: features.ppn ? 'Faktur & lunas' : 'Lunas', tone: 'selesai', cek: (r) => r.langkah === 'selesai' },
].filter((k) => features.ppn || k.key !== 'faktur')
const ringkas = computed(() => KOTAK.map((k) => ({ ...k, jumlah: all.value.filter(k.cek).length })))
const filter = ref(ringkas.value.find((k) => k.jumlah && k.key !== 'selesai')?.key || 'semua')
const cari = ref('')

const rows = computed(() => {
  const q = cari.value.trim().toLowerCase()
  const kotak = KOTAK.find((k) => k.key === filter.value)
  return all.value
    .filter((r) => filter.value === 'semua' || (filter.value === 'batal' ? r.langkah === 'batal' : kotak?.cek(r)))
    .filter((r) => !q || `${r.soNo} ${r.customerName}`.toLowerCase().includes(q))
    .sort((a, b) => String(b.orderDate).localeCompare(String(a.orderDate)))
})

// Tombol utama per SO = langkah berikutnya. Query `aksi` langsung membuka form di halaman SO.
const AKSI = {
  barang: { label: 'Isi Barang' },
  jadwal: { label: 'Terbitkan Tagihan' },
  kirim: { label: 'Kirim Barang', aksi: 'sj' },
  nota: { label: 'Buat Nota', aksi: 'nota' },
  faktur: { label: 'Tandai Faktur' },
  bayar: { label: 'Terima Bayar', aksi: 'bayar' },
  selesai: { label: 'Lihat', sekunder: true },
  batal: { label: 'Lihat', sekunder: true },
}
// Owner tidak boleh ubah SO: SO tanpa barang dibuka di detail saja.
const isiBarang = (r) => r.langkah === 'barang' && can('so.edit')
const tujuan = (r) => isiBarang(r) ? { name: 'sales-order-edit', params: { id: r.id } } : ({ name: 'sales-order-detail', params: { id: r.id }, query: AKSI[r.langkah].aksi ? { aksi: AKSI[r.langkah].aksi } : {} })

const KET = {
  barang: 'isi barang',
  jadwal: 'tagihan DP belum terbit',
  kirim: (r) => `terkirim ${r.progress}%`,
  nota: 'nota belum dibuat',
  faktur: 'belum faktur',
  bayar: (r) => `sisa tagihan ${rupiah(r.sisaTagihan)}`,
  selesai: 'selesai',
  batal: 'dibatalkan',
}
const ket = (r) => (typeof KET[r.langkah] === 'function' ? KET[r.langkah](r) : KET[r.langkah])

async function batalkan(row) {
  if (!(await konfirmasi(`Batalkan ${row.soNo}?`))) return
  const res = cancelSalesOrder(row.id)
  res.ok ? toast.success('Sales Order dibatalkan.') : toast.error(res.message)
}
</script>

<template>
  <div>
    <PageHeader title="Penjualan">
      <template #actions>
        <RouterLink v-if="can('so.create')" class="btn-primary" :to="{ name: 'sales-order-create' }">+ Buat Sales Order</RouterLink>
      </template>
    </PageHeader>

    <div v-if="!gate.ok" class="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800">
      {{ gate.message }}
      <RouterLink class="ml-1 font-semibold underline" :to="{ name: 'purchase-invoices' }">Catat Barang lewat Nota Supplier</RouterLink>
    </div>

    <EmptyState v-if="!db.salesOrders.length" title="Belum ada sales order" description="Sales order dibuat dari permintaan customer.">
      <RouterLink v-if="can('so.create') && gate.ok" class="btn-primary" :to="{ name: 'sales-order-create' }">Buat Sales Order</RouterLink>
    </EmptyState>

    <template v-else>
      <div class="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <button
          v-for="k in ringkas" :key="k.key" type="button"
          class="panel-tone px-4 py-3 pl-5 text-left transition"
          :class="[toneClass(k.tone), filter === k.key ? 'ring-2 ring-slate-900' : 'opacity-90 hover:opacity-100']"
          @click="filter = k.key"
        >
          <p class="text-[13px] font-semibold text-slate-700">{{ k.label }}</p>
          <p class="mt-1 text-2xl font-bold text-slate-900">{{ k.jumlah }} <span class="text-sm font-medium text-slate-500">SO</span></p>
        </button>
      </div>

      <div class="card">
        <div class="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3">
          <input v-model="cari" class="input max-w-sm flex-1" placeholder="Cari nomor SO atau customer…" />
          <button class="btn-sm" :class="filter === 'semua' ? 'btn-primary' : 'btn-secondary'" @click="filter = 'semua'">Tampilkan semua SO</button>
          <button class="btn-sm" :class="filter === 'batal' ? 'btn-primary' : 'btn-secondary'" @click="filter = 'batal'">Dibatalkan</button>

        </div>

        <ul class="divide-y divide-slate-200">
          <li v-for="r in rows" :key="r.id" class="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3.5 hover:bg-slate-50">
            <div class="min-w-[14rem] flex-1">
              <RouterLink class="font-semibold text-slate-900 hover:underline" :to="{ name: 'sales-order-detail', params: { id: r.id } }">{{ r.customerName }}</RouterLink>
              <p class="text-xs text-slate-500">SO {{ r.soNo }} · {{ tanggal(r.orderDate) }}</p>
            </div>

            <div class="w-60 text-sm">
              <div class="flex gap-1">
                <StatusBadge :status="r.status" />
                <StatusBadge v-if="r.bayar" :status="r.bayar" />
              </div>
              <p class="mt-1 text-xs" :class="r.langkah === 'selesai' ? 'text-olive-700' : 'text-slate-600'">{{ ket(r) }}</p>
            </div>

            <div class="w-32 text-right">
              <p class="text-xs text-slate-500">Nilai SO</p>
              <p class="font-bold text-slate-900">{{ rupiah(r.nilai) }}</p>
            </div>

            <div class="flex w-64 items-center justify-end gap-1">
              <RouterLink class="btn-sm" :class="AKSI[r.langkah].sekunder ? 'btn-secondary' : 'btn-primary'" :to="tujuan(r)">{{ r.langkah === 'barang' && !isiBarang(r) ? 'Lihat' : AKSI[r.langkah].label }}</RouterLink>
              <RouterLink v-if="can('so.edit') && r.status === 'open'" class="btn-ghost btn-sm" :to="{ name: 'sales-order-edit', params: { id: r.id } }">Ubah</RouterLink>
              <button v-if="can('so.cancel') && r.status === 'open'" class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="batalkan(r)">Batalkan</button>
            </div>
          </li>
          <li v-if="!rows.length" class="px-5 py-10 text-center text-slate-400">Kosong.</li>
        </ul>
      </div>
    </template>
  </div>
</template>
