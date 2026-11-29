<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppModal from '@/shared/components/AppModal.vue'
import { createBillingLetter, outstandingInvoicesOfCustomer, customerOf } from '@/services/sales'
import { rupiah, tanggal, today } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

// Dibuka dari satu baris invoice. Invoice itu langsung tercentang, tapi invoice lain
// customer yang sama yang belum lunas ikut terdaftar: sampel sheet SURAT TAGIHAN memang
// memuat beberapa invoice dalam satu surat.
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  invoice: { type: Object, default: null },
  // Dari kartu Nunggak di dashboard: semua nota telat customer itu langsung dicentang.
  preselect: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:modelValue', 'saved'])
const toast = useToast()
const router = useRouter()

const issuedAt = ref(today())
const note = ref('')
const selected = ref([])

const customer = computed(() => (props.invoice ? customerOf(props.invoice) : null))
const kandidat = computed(() =>
  props.invoice ? outstandingInvoicesOfCustomer(props.invoice.customerId) : [],
)
const total = computed(() =>
  kandidat.value.filter((i) => selected.value.includes(i.id)).reduce((a, i) => a + i.outstanding, 0),
)

// Isi ulang setiap modal dibuka, supaya tidak membawa sisa pilihan sebelumnya.
watch(
  () => [props.modelValue, props.invoice?.id],
  () => {
    if (!props.modelValue || !props.invoice) return
    issuedAt.value = today()
    note.value = ''
    selected.value = props.preselect.length ? [...props.preselect] : [props.invoice.id]
  },
  { immediate: true },
)

function submit() {
  if (!selected.value.length) return toast.error('Pilih minimal satu invoice.')
  const res = createBillingLetter({
    customerId: props.invoice.customerId,
    issuedAt: issuedAt.value,
    note: note.value,
    invoiceIds: selected.value,
  })
  if (!res.ok) {
    toast.error(res.message)
    // Kalau ditolak karena kembar, langsung tunjukkan surat yang sudah ada
    // daripada membiarkan pemakai menebak surat mana yang dimaksud.
    if (res.row) {
      emit('update:modelValue', false)
      router.push({ name: 'billing-letter-detail', params: { id: res.row.id } })
    }
    return
  }
  toast.success(`Surat tagihan ${res.row.letterNo} dibuat.`)
  emit('update:modelValue', false)
  emit('saved', res.row)
  router.push({ name: 'billing-letter-detail', params: { id: res.row.id } })
}
</script>

<template>
  <AppModal
    :model-value="modelValue"
    :title="'Buat Surat Tagihan — ' + (customer?.name || '')"
    size="lg"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form id="bl-form" class="space-y-5" @submit.prevent="submit">
      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label">Tanggal Surat</label>
          <input v-model="issuedAt" class="input" type="date" />
        </div>
        <div>
          <label class="label">Up. / Perhatian</label>
          <input class="input" :value="customer?.pic || '-'" disabled />
        </div>
      </div>

      <div>
        <p class="label">Invoice yang Ditagih</p>
        <div class="divide-y divide-slate-100 rounded-lg border border-slate-200">
          <label
            v-for="inv in kandidat"
            :key="inv.id"
            class="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
          >
            <input v-model="selected" type="checkbox" :value="inv.id" class="h-4 w-4 rounded border-slate-300" />
            <span class="flex-1">
              <span class="font-medium text-slate-800">{{ inv.invoiceNo }}</span>
              <span class="ml-2 text-slate-500">
                {{ tanggal(inv.invoiceDate) }}
                <template v-if="inv.dueDate"> · jatuh tempo {{ tanggal(inv.dueDate) }}</template>
              </span>
            </span>
            <span class="font-medium">{{ rupiah(inv.outstanding) }}</span>
          </label>
          <p v-if="!kandidat.length" class="px-4 py-6 text-center text-sm text-slate-400">
            Tidak ada invoice belum lunas untuk customer ini.
          </p>
        </div>
      </div>

      <div class="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3 text-sm">
        <span class="text-slate-500">Total sisa hutang yang ditagih</span>
        <span class="text-lg font-bold text-slate-900">{{ rupiah(total) }}</span>
      </div>

      <div>
        <label class="label">Catatan</label>
        <input v-model.trim="note" class="input" placeholder="Opsional" />
      </div>
    </form>
    <template #footer>
      <button class="btn-secondary" @click="emit('update:modelValue', false)">Batal</button>
      <button class="btn-primary" type="submit" form="bl-form">Simpan &amp; Lihat Surat</button>
    </template>
  </AppModal>
</template>
