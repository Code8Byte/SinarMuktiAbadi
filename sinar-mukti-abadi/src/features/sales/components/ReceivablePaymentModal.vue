<script setup>
import { ref, watch } from 'vue'
import AppModal from '@/shared/components/AppModal.vue'
import { recordReceivablePayment, salesInvoiceSummary } from '@/services/sales'
import { rupiah, today } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  invoice: { type: Object, default: null },
})
const emit = defineEmits(['update:modelValue', 'saved'])
const toast = useToast()

const sisa = ref(0)
const form = ref({ paidAt: today(), amount: 0, method: 'transfer', note: '' })

watch(
  () => [props.modelValue, props.invoice?.id],
  () => {
    if (!props.modelValue || !props.invoice) return
    sisa.value = salesInvoiceSummary(props.invoice).outstanding
    form.value = { paidAt: today(), amount: sisa.value, method: 'transfer', note: '' }
  },
  { immediate: true },
)

function submit() {
  const res = recordReceivablePayment({
    ...form.value,
    salesInvoiceId: props.invoice.id,
    amount: Number(form.value.amount),
  })
  if (!res.ok) return toast.error(res.message)
  toast.success('Pembayaran piutang dicatat.')
  emit('update:modelValue', false)
  emit('saved')
}
</script>

<template>
  <AppModal
    :model-value="modelValue"
    :title="'Terima Pembayaran ' + (invoice?.invoiceNo || '')"
    size="sm"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form id="recv-form" class="space-y-4" @submit.prevent="submit">
      <div>
        <label class="label">Tanggal Bayar</label>
        <input v-model="form.paidAt" class="input" type="date" />
      </div>
      <div>
        <label class="label">Jumlah (sisa {{ rupiah(sisa) }})</label>
        <input v-model.number="form.amount" class="input" type="number" min="0" step="1" />
      </div>
      <div>
        <label class="label">Metode</label>
        <select v-model="form.method" class="input">
          <option value="transfer">Transfer</option>
          <option value="cash">Cash</option>
          <option value="giro">Giro</option>
        </select>
      </div>
      <div>
        <label class="label">Catatan</label>
        <input v-model.trim="form.note" class="input" />
      </div>
    </form>
    <template #footer>
      <button class="btn-secondary" @click="emit('update:modelValue', false)">Batal</button>
      <button class="btn-primary" type="submit" form="recv-form">Simpan</button>
    </template>
  </AppModal>
</template>
