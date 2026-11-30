<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/shared/components/PageHeader.vue'
import WorkCard from './components/WorkCard.vue'
import ReceivablePaymentModal from '@/features/sales/components/ReceivablePaymentModal.vue'
import BillingLetterFormModal from '@/features/sales/components/BillingLetterFormModal.vue'
import { find } from '@/services/db'
import { worklist } from '@/services/worklist'
import { company, features } from '@/config/company'
import { purchaseInvoiceRows } from '@/services/purchasing'
import { addDaysIso } from '@/services/rekap'
import { toneClass } from '@/shared/utils/tone'
import { tanggal, tanggalPanjang, today } from '@/shared/utils/format'
import { usePermission } from '@/shared/composables/usePermission'

const { can } = usePermission()
const w = computed(() => worklist())

// Choice overload: empat tab, bukan empat kolom sekaligus. Hitungannya tetap tercetak
// di tabnya, jadi "dikasih tahu, bukan mencari" tidak hilang gara-gara kolom jadi tab.
const KOLOM = [
  { key: 'dikirim', label: 'Perlu Dikirim', tone: 'jalan', lihat: 'sales-orders' },
  { key: 'diinvoice', label: 'Perlu Diinvoice', tone: 'jalan', lihat: 'sales-orders' },
  { key: 'ditagih', label: 'Perlu Ditagih', tone: 'perhatian', lihat: 'receivables' },
  // Nunggak dikelompokkan per customer: satu kartu "nunggak 3x", satu surat tagihan.
  { key: 'nunggakCustomer', label: 'Nunggak', tone: 'masalah', lihat: 'receivables' },
  // Hutang ke supplier yang telat atau jatuh tempo dalam 7 hari.
  ...(features.purchasing && can('purchase.payment.record')
    ? [{ key: 'bayarSupplier', label: 'Bayar Supplier', tone: 'perhatian', lihat: 'purchase-invoices' }]
    : []),
]


// Tombol untuk MEMULAI pekerjaan baru selalu ada di atas, supaya tidak perlu dicari di menu.
const MULAI = [
  { label: '+ Buat Sales Order', ket: 'Ada pesanan customer', to: { name: 'sales-order-create' }, cap: 'so.create' },
  { label: '+ Catat Nota Supplier', ket: 'Ada barang masuk dari supplier', to: { name: 'purchase-invoices' }, cap: 'purchase.invoice.manage', feature: 'purchasing' },
  { label: 'Daftar Sales Order', ket: 'Cari & buka order', to: { name: 'sales-orders' }, cap: 'so.view' },
  { label: 'Laporan & Unduh Excel', ket: 'Rekap penjualan / pembelian', to: { name: 'report-sales' }, cap: 'report.view' },
].filter((m) => (!m.feature || features[m.feature]) && can(m.cap))

const bayarSupplier = computed(() => {
  if (!features.purchasing) return []
  const batas = addDaysIso(today(), 7)
  return purchaseInvoiceRows()
    .filter((r) => r.outstanding > 0 && (!r.dueDate || r.dueDate <= batas))
    .sort((a, b) => String(a.dueDate || a.invoiceDate).localeCompare(String(b.dueDate || b.invoiceDate)))
    .map((r) => ({
      kind: 'beli', id: r.id, invoiceNo: r.invoiceNo, customerName: r.supplierName, outstanding: r.outstanding,
      dueDate: r.dueDate, telat: Boolean(r.dueDate && r.dueDate < today()),
    }))
})

const MAKS = 6

const kolom = computed(() =>
  KOLOM.map((k) => {
    const semua = k.key === 'bayarSupplier' ? bayarSupplier.value : w.value[k.key]
    return { ...k, semua, kartu: semua.slice(0, MAKS), sisa: Math.max(semua.length - MAKS, 0) }
  }),
)

const kosong = computed(() => kolom.value.every((k) => k.semua.length === 0))

// Terbuka di tab paling mendesak yang memang berisi: nunggak dulu, lalu ditagih,
// baru alur kerja. Admin tidak perlu memilih tab untuk menemukan pekerjaan.
const PRIORITAS = ['nunggakCustomer', 'ditagih', 'dikirim', 'diinvoice', 'bayarSupplier']
// Tab yang dipilih disimpan di URL (?tab=), jadi tombol Back kembali ke tab yang sama.
const route = useRoute()
const router = useRouter()
const aktif = ref(route.query.tab || 'dikirim')
const arah = ref(1)
const dipilihSendiri = ref(Boolean(route.query.tab))

watch(
  kolom,
  (list) => {
    const berisi = (key) => Boolean(list.find((k) => k.key === key)?.semua.length)
    // Sekali admin memilih tab sendiri, jangan pernah ditarik pindah lagi —
    // kecuali tab itu memang sudah kosong.
    if (dipilihSendiri.value && berisi(aktif.value)) return
    aktif.value = PRIORITAS.find(berisi) || 'dikirim'
  },
  { immediate: true },
)

const urutan = (key) => KOLOM.findIndex((k) => k.key === key)

function pilih(key) {
  arah.value = urutan(key) > urutan(aktif.value) ? 1 : -1
  dipilihSendiri.value = true
  aktif.value = key
  router.replace({ query: { ...route.query, tab: key } })
}

const tampil = computed(() => kolom.value.find((k) => k.key === aktif.value) || kolom.value[0])

function ketSo(c) {
  if (c.kosong) return ['isi barang']
  const bagian = []
  if (c.sisaQty > 0) bagian.push(`sisa ${c.sisaQty} belum dikirim`)
  if (c.sjSiap > 0) bagian.push(`${c.sjSiap} surat jalan siap ditagih`)
  bagian.push(`terkirim ${c.percent}%`)
  return bagian
}

function ketInvoice(c) {
  const bagian = []
  if (c.hariTelat > 0) bagian.push(`telat ${c.hariTelat} hari`)
  else if (c.dueDate) bagian.push(`jatuh tempo ${tanggal(c.dueDate)}`)
  else bagian.push('cash, belum dibayar')
  if (c.sudahDitagihSejak !== null) {
    bagian.push(c.sudahDitagihSejak === 0 ? 'sudah ditagih hari ini' : `sudah ditagih ${c.sudahDitagihSejak} hari lalu`)
  }
  return bagian
}

// Modal butuh baris invoice sebenarnya (perlu customerId dan total),
// bukan kartu papan yang hanya memuat yang ditampilkan.
const payOpen = ref(false)
const suratOpen = ref(false)
const target = ref(null)

function openPay(c) {
  target.value = find('salesInvoices', c.id)
  payOpen.value = true
}

const pilihanSurat = ref([])

// Semua nota telat customer itu langsung tercentang: ditagih dalam satu surat.
function openSurat(c) {
  target.value = find('salesInvoices', c.invoiceIds[0])
  pilihanSurat.value = c.invoiceIds
  suratOpen.value = true
}

function ketNunggak(c) {
  const bagian = [`${c.jumlahNunggak} nota: ${c.invoiceNos.join(', ')}`, `telat terlama ${c.hariTelat} hari`]
  if (c.sudahDitagihSejak !== null) {
    bagian.push(c.sudahDitagihSejak === 0 ? 'sudah ditagih hari ini' : `sudah ditagih ${c.sudahDitagihSejak} hari lalu`)
  }
  return bagian
}

const judulKartu = (c) => (c.kind === 'so' ? 'SO ' + c.soNo : c.kind === 'customer' || c.kind === 'beli' ? c.customerName : c.invoiceNo)
const subjudulKartu = (c) => (c.kind === 'customer' ? `Nunggak ${c.jumlahNunggak}x` : c.kind === 'beli' ? 'Nota ' + c.invoiceNo : c.customerName)
const ketBeli = (c) => [c.telat ? 'telat sejak ' + tanggal(c.dueDate) : c.dueDate ? 'jatuh tempo ' + tanggal(c.dueDate) : 'cash, bayar langsung']
const ketKartu = (c) => (c.kind === 'so' ? ketSo(c) : c.kind === 'customer' ? ketNunggak(c) : c.kind === 'beli' ? ketBeli(c) : ketInvoice(c))
const tautanBuka = (c) =>
  c.kind === 'beli'
    ? { name: 'purchase-invoice-detail', params: { id: c.id } }
    : c.kind === 'so'
    ? { name: 'sales-order-detail', params: { id: c.id } }
    : c.kind === 'customer'
      ? { name: 'receivables' }
      : { name: 'sales-invoice-detail', params: { id: c.id } }
</script>

<template>
  <div>
    <PageHeader title="Beranda" :subtitle="company.name + ' · ' + tanggalPanjang(today())" />

    <div class="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <RouterLink
        v-for="(m, i) in MULAI" :key="m.label" :to="m.to"
        class="rounded-xl border-2 px-4 py-3 transition hover:-translate-y-0.5 hover:shadow-md"
        :class="i < 2 ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-300 bg-surface text-slate-900 hover:border-slate-500'"
      >
        <p class="font-bold">{{ m.label }}</p>
      </RouterLink>
    </div>

    <h2 class="mb-2 text-sm font-semibold text-slate-700">Perlu dikerjakan</h2>

    <div v-if="kosong" class="panel-tone tone-selesai px-6 py-10 pl-7 text-center">
      <p class="text-lg font-semibold text-slate-900">Tidak ada yang perlu dikerjakan</p>
      <p class="mt-1 text-sm text-slate-600">
        Semua barang sudah terkirim, semua surat jalan sudah diinvoice, dan semua invoice sudah dibayar lunas.
      </p>
    </div>

    <div v-else>
      <!-- Connectedness: tab menempel langsung ke panelnya, satu permukaan tanpa celah. -->
      <div class="reel-tabs" role="tablist">
        <button
          v-for="k in kolom"
          :key="k.key"
          class="reel-tab"
          :class="[k.key === aktif && 'reel-tab-active', k.key === aktif && toneClass(k.tone)]"
          role="tab"
          :aria-selected="k.key === aktif"
          @click="pilih(k.key)"
        >
          <span>{{ k.label }}</span>
          <span
            class="reel-count"
            :class="k.semua.length
              ? (k.key === aktif ? 'bg-slate-900 text-white' : 'bg-slate-300 text-slate-700')
              : 'bg-slate-200 text-slate-400'"
          >{{ k.semua.length }}</span>
        </button>
      </div>

      <div class="reel-panel relative overflow-hidden">
        <Transition :name="arah > 0 ? 'reel' : 'reelbalik'">
          <div :key="tampil.key" class="flex flex-col gap-3">
            <WorkCard
              v-for="c in tampil.kartu"
              :key="c.kind + c.id"
              :tone="tampil.tone"
              :title="judulKartu(c)"
              :subtitle="subjudulKartu(c)"
              :lines="ketKartu(c)"
              :amount="c.kind === 'so' ? c.nilai : c.outstanding"
            >
              <template #actions>
                <!-- Choice overload: satu aksi utama per kartu, plus satu tautan yang diredam. -->
                <RouterLink
                  v-if="tampil.key === 'dikirim' && c.kosong && can('so.edit')"
                  class="btn-primary btn-sm"
                  :to="{ name: 'sales-order-edit', params: { id: c.id } }"
                >Isi Barang</RouterLink>

                <RouterLink
                  v-else-if="tampil.key === 'dikirim' && can('sj.manage')"
                  class="btn-primary btn-sm"
                  :to="{ name: 'sales-order-detail', params: { id: c.id }, query: { aksi: 'sj' } }"
                >Buat Surat Jalan</RouterLink>

                <RouterLink
                  v-else-if="tampil.key === 'diinvoice' && can('invoice.create')"
                  class="btn-primary btn-sm"
                  :to="{ name: 'sales-order-detail', params: { id: c.id }, query: { aksi: 'nota' } }"
                >Buat Nota</RouterLink>

                <button
                  v-else-if="tampil.key === 'nunggakCustomer' && can('billing.manage')"
                  class="btn-primary btn-sm"
                  @click="openSurat(c)"
                >Tagih {{ c.jumlahNunggak }} nota dalam 1 surat</button>

                <button
                  v-else-if="tampil.key === 'ditagih' && can('receivable.record')"
                  class="btn-primary btn-sm"
                  @click="openPay(c)"
                >Terima Bayar</button>

                <RouterLink
                  v-else-if="tampil.key === 'bayarSupplier'"
                  class="btn-primary btn-sm"
                  :to="{ name: 'purchase-invoice-detail', params: { id: c.id }, query: { aksi: 'bayar' } }"
                >Bayar</RouterLink>

                <RouterLink class="btn-secondary btn-sm ml-auto" :to="tautanBuka(c)">Lihat detail</RouterLink>
              </template>
            </WorkCard>

            <RouterLink
              v-if="tampil.sisa"
              class="rounded-lg px-3 py-2 text-center text-sm font-semibold text-brand-700 hover:bg-brand-50"
              :to="{ name: tampil.lihat }"
            >+{{ tampil.sisa }} lagi di daftar lengkap</RouterLink>

            <p v-if="!tampil.semua.length" class="px-3 py-8 text-center text-sm text-slate-400">
              Tidak ada pekerjaan di tahap ini.
            </p>
          </div>
        </Transition>
      </div>
    </div>

    <ReceivablePaymentModal v-model="payOpen" :invoice="target" />
    <BillingLetterFormModal v-model="suratOpen" :invoice="target" :preselect="pilihanSurat" />
  </div>
</template>

<style scoped>
/* Slot reel: panel berputar vertikal saat tab berganti, arahnya ikut arah pindah tab. */
.reel-enter-active,
.reel-leave-active,
.reelbalik-enter-active,
.reelbalik-leave-active {
  transition: opacity 180ms ease-out, transform 180ms ease-out;
}
.reel-leave-active,
.reelbalik-leave-active {
  position: absolute;
  inset: 0 1rem;
}
.reel-enter-from { opacity: 0; transform: translateY(18px); }
.reel-leave-to { opacity: 0; transform: translateY(-18px); }
.reelbalik-enter-from { opacity: 0; transform: translateY(-18px); }
.reelbalik-leave-to { opacity: 0; transform: translateY(18px); }
</style>
