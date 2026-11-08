<script setup>
import { ref, watch } from 'vue'
import AppModal from '@/shared/components/AppModal.vue'
import { recordReceivablePayment, recordPaymentAcrossSo, salesInvoiceSummary, soBilling } from '@/services/sales'
import { rupiah, today } from '@/shared/utils/format'
import { kecilkanGambar } from '@/shared/utils/image'
import { useToast } from '@/shared/composables/useToast'

// Dua mode: satu invoice, atau satu SO utuh. Mode SO dipakai saat customer bayar
// lebih awal / melunasi beberapa cicilan sekaligus dengan satu transferan.
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  invoice: { type: Object, default: null },
  so: { type: Object, default: null },
})
const emit = defineEmits(['update:modelValue', 'saved'])
const toast = useToast()

const sisa = ref(0)
const form = ref({ paidAt: today(), amount: 0, method: 'transfer', note: '', bukti: '' })
const buktiError = ref('')
const buktiNama = ref('')

watch(
  () => [props.modelValue, props.invoice?.id, props.so?.id],
  () => {
    if (!props.modelValue || !(props.invoice || props.so)) return
    sisa.value = props.so ? soBilling(props.so).sisa : salesInvoiceSummary(props.invoice).outstanding
    form.value = { paidAt: today(), amount: sisa.value, method: 'transfer', note: '', bukti: '' }
    buktiError.value = ''
    buktiNama.value = ''
  },
  { immediate: true },
)

// Bukti transfer bersifat opsional. Gambarnya diperkecil dulu karena seluruh
// database tinggal di satu string localStorage — lihat shared/utils/image.js.
async function pilihBukti(e) {
  const file = e.target.files?.[0]
  buktiError.value = ''
  if (!file) return
  try {
    form.value.bukti = await kecilkanGambar(file)
    buktiNama.value = file.name
  } catch (err) {
    form.value.bukti = ''
    buktiNama.value = ''
    buktiError.value = err.message
    e.target.value = ''
  }
}

function hapusBukti() {
  form.value.bukti = ''
  buktiNama.value = ''
  buktiError.value = ''
}

function submit() {
  const data = {
    ...form.value,
    bukti: form.value.method === 'transfer' ? form.value.bukti : '',
    amount: Number(form.value.amount),
  }
  const res = props.so
    ? recordPaymentAcrossSo(props.so.id, data)
    : recordReceivablePayment({ ...data, salesInvoiceId: props.invoice.id })
  if (!res.ok) return toast.error(res.message)
  toast.success(
    res.alokasi?.length > 1
      ? `Pembayaran dicatat dan dibagi ke ${res.alokasi.length} tagihan.`
      : 'Pembayaran piutang dicatat.',
  )
  emit('update:modelValue', false)
  emit('saved')
}
</script>

<template>
  <AppModal
    :model-value="modelValue"
    :title="so ? 'Terima Pembayaran SO ' + so.soNo : 'Terima Pembayaran ' + (invoice?.invoiceNo || '')"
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
        <p v-if="so" class="mt-1 text-xs text-slate-500">
          Dialokasikan otomatis ke tagihan yang jatuh temponya paling dekat lebih dulu,
          jadi bisa dipakai untuk melunasi beberapa cicilan sekaligus.
        </p>
      </div>
      <div>
        <label class="label">Metode</label>
        <select v-model="form.method" class="input">
          <option value="transfer">Transfer</option>
          <option value="cash">Cash</option>
          <option value="giro">Giro</option>
        </select>
      </div>
      <div v-if="form.method === 'transfer'">
        <label class="label">Bukti Transfer <span class="font-normal text-slate-500">(opsional)</span></label>
        <input type="file" accept="image/*" class="input" @change="pilihBukti" />
        <p v-if="buktiError" class="mt-1 text-xs font-semibold text-rust-700">{{ buktiError }}</p>
        <div v-else-if="form.bukti" class="mt-2 flex items-center gap-3">
          <img :src="form.bukti" alt="Bukti transfer" class="h-16 w-16 rounded-md object-cover ring-1 ring-slate-300" />
          <span class="min-w-0 flex-1 truncate text-xs text-slate-500">{{ buktiNama }}</span>
          <button type="button" class="btn-ghost btn-sm text-rust-700" @click="hapusBukti">Hapus</button>
        </div>
        <p v-else class="mt-1 text-xs text-slate-500">Gambar otomatis diperkecil supaya penyimpanan tidak penuh.</p>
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
