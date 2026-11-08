<script setup>
import { computed, ref, watch } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import WorkCard from './components/WorkCard.vue'
import ReceivablePaymentModal from '@/features/sales/components/ReceivablePaymentModal.vue'
import BillingLetterFormModal from '@/features/sales/components/BillingLetterFormModal.vue'
import { find } from '@/services/db'
import { worklist } from '@/services/worklist'
import { company } from '@/config/company'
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
  { key: 'nunggak', label: 'Nunggak', tone: 'masalah', lihat: 'receivables' },
]

const MAKS = 6

const kolom = computed(() =>
  KOLOM.map((k) => {
    const semua = w.value[k.key]
    return { ...k, semua, kartu: semua.slice(0, MAKS), sisa: Math.max(semua.length - MAKS, 0) }
  }),
)

const kosong = computed(() => kolom.value.every((k) => k.semua.length === 0))

// Terbuka di tab paling mendesak yang memang berisi: nunggak dulu, lalu ditagih,
// baru alur kerja. Admin tidak perlu memilih tab untuk menemukan pekerjaan.
const PRIORITAS = ['nunggak', 'ditagih', 'dikirim', 'diinvoice']
const aktif = ref('dikirim')
const arah = ref(1)
const dipilihSendiri = ref(false)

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
}

const tampil = computed(() => kolom.value.find((k) => k.key === aktif.value) || kolom.value[0])

function ketSo(c) {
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

function openSurat(c) {
  target.value = find('salesInvoices', c.id)
  suratOpen.value = true
}
</script>

<template>
  <div>
    <PageHeader title="Apa yang perlu dikerjakan" :subtitle="company.name + ' · ' + tanggalPanjang(today())" />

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
              :title="c.kind === 'so' ? 'SO ' + c.soNo : c.invoiceNo"
              :subtitle="c.customerName"
              :lines="c.kind === 'so' ? ketSo(c) : ketInvoice(c)"
              :amount="c.kind === 'so' ? c.nilai : c.outstanding"
            >
              <template #actions>
                <!-- Choice overload: satu aksi utama per kartu, plus satu tautan yang diredam. -->
                <RouterLink
                  v-if="tampil.key === 'dikirim' && can('sj.manage')"
                  class="btn-primary btn-sm"
                  :to="{ name: 'sales-order-detail', params: { id: c.id }, query: { aksi: 'sj' } }"
                >Buat Surat Jalan</RouterLink>

                <RouterLink
                  v-else-if="tampil.key === 'diinvoice' && can('invoice.create')"
                  class="btn-primary btn-sm"
                  :to="{ name: 'sales-order-detail', params: { id: c.id }, query: { aksi: 'nota' } }"
                >Buat Nota</RouterLink>

                <button
                  v-else-if="tampil.key === 'nunggak' && can('billing.manage')"
                  class="btn-primary btn-sm"
                  @click="openSurat(c)"
                >Kirim Surat Tagihan</button>

                <button
                  v-else-if="tampil.key === 'ditagih' && can('receivable.record')"
                  class="btn-primary btn-sm"
                  @click="openPay(c)"
                >Terima Bayar</button>

                <RouterLink
                  class="btn-ghost btn-sm ml-auto"
                  :to="c.kind === 'so'
                    ? { name: 'sales-order-detail', params: { id: c.id } }
                    : { name: 'sales-invoice-detail', params: { id: c.id } }"
                >Buka</RouterLink>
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
    <BillingLetterFormModal v-model="suratOpen" :invoice="target" />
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
