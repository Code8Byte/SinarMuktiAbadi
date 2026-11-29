<script setup>
import { computed, ref, watch } from 'vue'
import { db, find } from '@/services/db'
import AppModal from '@/shared/components/AppModal.vue'
import { recordReceivablePayment, recordPaymentAcrossSo, salesInvoiceSummary, soBilling, nominalSahSo } from '@/services/sales'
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
// Lock payment: hanya nominal yang pas melunasi tagihan utuh yang diterima.
const nominalSah = ref([])
const form = ref({ paidAt: today(), amount: 0, cashAccountId: null, note: '', bukti: '' })
// Default ke bank yang paling sering dipakai: penerimaan customer biasanya transfer.
const defaultAkun = () => (db.receivablePayments.at(-1)?.cashAccountId || db.cashAccounts.find((a) => a.code !== 'CASH-001')?.id || db.cashAccounts[0]?.id)
const isCash = computed(() => find('cashAccounts', form.value.cashAccountId)?.code === 'CASH-001')
const buktiError = ref('')
const buktiNama = ref('')

watch(
  () => [props.modelValue, props.invoice?.id, props.so?.id],
  () => {
    if (!props.modelValue || !(props.invoice || props.so)) return
    sisa.value = props.so ? soBilling(props.so).sisa : salesInvoiceSummary(props.invoice).outstanding
    nominalSah.value = props.so ? nominalSahSo(props.so.id) : [sisa.value]
    form.value = { paidAt: today(), amount: sisa.value, cashAccountId: defaultAkun(), note: '', bukti: '' }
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
    // `method` tetap diisi supaya tampilan & data lama tetap konsisten.
    method: isCash.value ? 'cash' : 'transfer',
    bukti: isCash.value ? '' : form.value.bukti,
    amount: Number(form.value.amount),
  }
  if (!find('cashAccounts', data.cashAccountId)) return toast.error('Pilih diterima di kas/bank mana.')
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
        <div v-if="so && nominalSah.length > 1" class="mt-2 flex flex-wrap gap-1.5">
          <button
            v-for="(n, i) in nominalSah"
            :key="n"
            type="button"
            class="btn-sm"
            :class="Number(form.amount) === n ? 'btn-primary' : 'btn-secondary'"
            @click="form.amount = n"
          >{{ i + 1 }} tagihan · {{ rupiah(n) }}</button>
        </div>
        <p class="mt-1 text-xs text-slate-500">
          <template v-if="so">Dialokasikan ke tagihan yang jatuh temponya paling dekat lebih dulu. </template>
          Nominal harus pas melunasi tagihan; uang yang kurang tidak bisa dicatat.
        </p>
      </div>
      <div>
        <label class="label">Diterima di</label>
        <select v-model="form.cashAccountId" class="input">
          <option v-for="a in db.cashAccounts" :key="a.id" :value="a.id">{{ a.code }} · {{ a.name }}</option>
        </select>
      </div>
      <div v-if="!isCash">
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
