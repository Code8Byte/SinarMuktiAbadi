<script setup>
import { computed, ref, watch } from 'vue'
import AppModal from '@/shared/components/AppModal.vue'
import { db, find } from '@/services/db'
import {
  saveSalesInvoice, uninvoicedDeliveryNotes, deliveryNoteValue, customerOf, computeTotals, soTerms,
} from '@/services/sales'
import { features } from '@/config/company'
import { tahapLabel } from '@/services/numbering'
import { rupiah, tanggal, today, addDays } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

// soId: kalau diisi, SO dikunci (dipakai dari halaman detail SO).
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  soId: { type: [Number, String], default: null },
  invoiceId: { type: [Number, String], default: null },
})
const emit = defineEmits(['update:modelValue', 'saved'])
const toast = useToast()

const LABEL = { sudah: 'Sudah Faktur', belum: 'Belum Faktur', tanpa: 'Tanpa Faktur' }

const soWithPendingSj = computed(() => db.salesOrders.filter((so) => uninvoicedDeliveryNotes(so.id).length))

function blank() {
  return {
    salesOrderId: props.soId ? Number(props.soId) : soWithPendingSj.value[0]?.id || null,
    customerId: null,
    invoiceDate: today(),
    fakturStatus: features.ppn ? 'belum' : 'tanpa',
    fakturNo: '',
    paymentType: 'tempo',
    dueDate: addDays(today(), 30),
    deliveryNoteIds: [],
    note: '',
  }
}

const form = ref(blank())

// Isi ulang form setiap modal dibuka, supaya tidak membawa sisa input sebelumnya.
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    const row = props.invoiceId ? find('salesInvoices', props.invoiceId) : null
    form.value = row
      ? {
          salesOrderId: row.salesOrderId,
          customerId: row.customerId,
          invoiceDate: row.invoiceDate,
          fakturStatus: row.fakturStatus,
          fakturNo: row.fakturNo || '',
          paymentType: row.paymentType,
          dueDate: row.dueDate || addDays(row.invoiceDate, 30),
          deliveryNoteIds: [...(row.deliveryNoteIds || [])],
          note: row.note || '',
        }
      : blank()
    // Default invoice baru: tagih semua surat jalan yang belum diinvoice.
    if (!row) form.value.deliveryNoteIds = uninvoicedDeliveryNotes(form.value.salesOrderId).map((sj) => sj.id)
  },
  { immediate: true },
)

const soLocked = computed(() => Boolean(props.soId) || Boolean(props.invoiceId))

// Jenis bayar & jatuh tempo tidak ditanyakan lagi: sudah disepakati di SO.
const terms = computed(() => {
  const so = find('salesOrders', form.value.salesOrderId)
  return so?.paymentTerm ? soTerms(so) : null
})

const availableSj = computed(() => {
  if (!form.value.salesOrderId) return []
  const current = props.invoiceId ? find('salesInvoices', props.invoiceId)?.deliveryNoteIds || [] : []
  const merged = [...uninvoicedDeliveryNotes(form.value.salesOrderId)]
  current
    .map((id) => find('deliveryNotes', id))
    .filter((sj) => sj && sj.salesOrderId === Number(form.value.salesOrderId))
    .forEach((sj) => { if (!merged.some((m) => m.id === sj.id)) merged.push(sj) })
  return merged.sort((a, b) => a.batchNo - b.batchNo)
})

watch(
  () => form.value.salesOrderId,
  (id) => {
    const so = find('salesOrders', id)
    form.value.customerId = so?.customerId || null
  },
  { immediate: true },
)

const dpp = computed(() => form.value.deliveryNoteIds.reduce((a, id) => a + deliveryNoteValue(find('deliveryNotes', id)), 0))
const preview = computed(() => computeTotals(dpp.value, features.ppn))

function submit() {
  const f = form.value
  if (!f.salesOrderId) return toast.error('Pilih sales order.')
  if (!f.deliveryNoteIds.length) return toast.error('Pilih minimal satu surat jalan.')
  const res = saveSalesInvoice(
    { ...f, salesOrderId: Number(f.salesOrderId), customerId: Number(f.customerId) },
    props.invoiceId,
  )
  if (!res.ok) return toast.error(res.message)
  toast.success(props.invoiceId ? 'Invoice diperbarui.' : 'Invoice ' + res.row.invoiceNo + ' dibuat.')
  emit('update:modelValue', false)
  emit('saved', res.row)
}
</script>

<template>
  <AppModal
    :model-value="modelValue"
    :title="invoiceId ? 'Ubah Invoice' : 'Buat Invoice Penjualan'"
    size="lg"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form id="si-form" class="space-y-5" @submit.prevent="submit">
      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label">Sales Order</label>
          <select v-model="form.salesOrderId" class="input" :disabled="soLocked">
            <option v-for="so in (soLocked ? db.salesOrders : soWithPendingSj)" :key="so.id" :value="so.id">
              {{ so.soNo }} — {{ customerOf(so)?.name }}
            </option>
          </select>
        </div>
        <div>
          <label class="label">Tanggal Invoice</label>
          <input v-model="form.invoiceDate" class="input" type="date" />
        </div>
        <div>
          <label class="label">Status Faktur</label>
          <select v-model="form.fakturStatus" class="input">
            <option v-for="s in features.fakturStatuses" :key="s" :value="s">{{ LABEL[s] }}</option>
          </select>
        </div>
        <div>
          <label class="label">No. Faktur (opsional)</label>
          <input v-model.trim="form.fakturNo" class="input" placeholder="Kosong = sama dengan No. SO" />
        </div>
        <div v-if="terms" class="sm:col-span-2">
          <label class="label">Kesepakatan Bayar (dari SO)</label>
          <p class="rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
            {{ terms.label }}
            <template v-if="terms.kind === 'tempo'"> &middot; jatuh tempo {{ terms.tempoDays }} hari setelah invoice</template>
            <template v-if="terms.kind === 'full'"> &middot; tanpa jatuh tempo</template>
          </p>
        </div>
        <template v-else>
          <div>
            <label class="label">Jenis Pembayaran</label>
            <select v-model="form.paymentType" class="input">
              <option value="cash">Cash</option>
              <option value="tempo">Tempo</option>
            </select>
          </div>
          <div>
            <label class="label">Jatuh Tempo</label>
            <input v-model="form.dueDate" class="input" type="date" :disabled="form.paymentType === 'cash'" />
          </div>
        </template>
        <p v-if="features.ppn" class="flex items-end pb-2 text-sm text-slate-500">
          PPN 11% dikenakan otomatis.
        </p>
      </div>

      <div>
        <p class="label">Surat Jalan yang Ditagih</p>
        <div class="divide-y divide-slate-100 rounded-lg border border-slate-200">
          <label v-for="sj in availableSj" :key="sj.id" class="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50">
            <input v-model="form.deliveryNoteIds" type="checkbox" :value="sj.id" class="h-4 w-4 rounded border-slate-300" />
            <span class="flex-1">
              <span class="font-medium text-slate-800">{{ sj.sjNo }}</span>
              <span class="ml-2 text-slate-500">Tahap {{ tahapLabel(sj.batchNo) }} · {{ tanggal(sj.deliveredAt) }}</span>
            </span>
            <span class="font-medium">{{ rupiah(deliveryNoteValue(sj)) }}</span>
          </label>
          <p v-if="!availableSj.length" class="px-4 py-6 text-center text-sm text-slate-400">Tidak ada surat jalan yang bisa ditagih untuk SO ini.</p>
        </div>
      </div>

      <div class="rounded-lg bg-slate-50 p-4 text-sm">
        <div class="flex justify-between py-0.5"><span class="text-slate-500">DPP</span><span>{{ rupiah(preview.dpp) }}</span></div>
        <div class="flex justify-between py-0.5"><span class="text-slate-500">PPN</span><span>{{ rupiah(preview.ppn) }}</span></div>
        <div class="mt-1 flex justify-between border-t border-slate-200 pt-2 font-semibold"><span>Total Invoice</span><span>{{ rupiah(preview.total) }}</span></div>
      </div>

      <div>
        <label class="label">Catatan</label>
        <input v-model.trim="form.note" class="input" />
      </div>
    </form>
    <template #footer>
      <button class="btn-secondary" @click="emit('update:modelValue', false)">Batal</button>
      <button class="btn-primary" type="submit" form="si-form">Simpan</button>
    </template>
  </AppModal>
</template>
