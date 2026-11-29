<script setup>
import { computed, ref } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import StatCard from '@/shared/components/StatCard.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import { hutangPerSupplier } from '@/services/purchasing'
import { rupiah, tanggal, today } from '@/shared/utils/format'

// Ikut sheet SUPPLIER di Excel customer: satu baris per supplier, klik untuk lihat notanya.
const semua = ref(false)
const list = computed(() =>
  hutangPerSupplier()
    .filter((s) => semua.value || s.outstanding > 0)
    .sort((a, b) => b.outstanding - a.outstanding),
)
const buka = ref(null)
const all = computed(() => hutangPerSupplier())
const telat = (inv) => inv.outstanding > 0 && inv.dueDate && inv.dueDate < today()
</script>

<template>
  <div>
    <PageHeader title="Hutang Supplier" />

    <div class="mb-6 grid gap-4 sm:grid-cols-3">
      <StatCard label="Total Hutang" :value="rupiah(all.reduce((a, s) => a + s.outstanding, 0))" tone="perhatian" />
      <StatCard label="Nota Belum Lunas" :value="all.reduce((a, s) => a + s.openCount, 0)" tone="perhatian" />
      <StatCard label="Nota Lewat Jatuh Tempo" :value="all.flatMap((s) => s.invoices).filter(telat).length" tone="masalah" />
    </div>

    <div class="card">
      <div class="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <label class="flex items-center gap-2 text-sm"><input v-model="semua" type="checkbox" class="h-4 w-4" /> Tampilkan yang lunas</label>
      </div>
      <div class="table-wrap">
        <table class="tbl whitespace-nowrap">
          <thead><tr><th>Kode</th><th>Supplier</th><th>Rekening</th><th>U/P</th><th class="text-right">Jumlah Nota</th><th class="text-right">Hutang</th><th class="text-right">Pembayaran</th><th class="text-right">Hutang Akhir</th><th>Jatuh Tempo Terdekat</th></tr></thead>
          <tbody>
            <template v-for="s in list" :key="s.id">
              <tr class="cursor-pointer hover:bg-slate-50" @click="buka = buka === s.id ? null : s.id">
                <td class="font-mono text-xs text-slate-500">{{ s.code }}</td>
                <td class="font-medium text-slate-800">{{ buka === s.id ? '▾' : '▸' }} {{ s.name }}</td>
                <td class="whitespace-normal text-xs">{{ s.bankAccount || '-' }}</td>
                <td>{{ s.pic || '-' }}</td>
                <td class="text-right">{{ s.invoiceCount }}</td>
                <td class="text-right">{{ rupiah(s.total) }}</td>
                <td class="text-right">{{ rupiah(s.paid) }}</td>
                <td class="text-right font-semibold" :class="s.outstanding > 0 ? 'text-rust-700' : 'text-olive-700'">{{ rupiah(s.outstanding) }}</td>
                <td :class="s.nextDue && s.nextDue < today() ? 'font-semibold text-rust-700' : ''">{{ s.nextDue ? tanggal(s.nextDue) : '-' }}</td>
              </tr>
              <tr v-if="buka === s.id">
                <td colspan="9" class="bg-slate-50 p-0">
                  <table class="tbl">
                    <tbody>
                      <tr v-for="inv in s.invoices.filter((i) => semua || i.outstanding > 0)" :key="inv.id">
                        <td class="pl-10">{{ tanggal(inv.invoiceDate) }}</td>
                        <td><RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'purchase-invoice-detail', params: { id: inv.id } }">{{ inv.invoiceNo }}</RouterLink></td>
                        <td>{{ inv.tempoDays ? inv.tempoDays + ' hari' : 'Cash' }}</td>
                        <td :class="telat(inv) ? 'font-semibold text-rust-700' : ''">{{ inv.dueDate ? 'JT ' + tanggal(inv.dueDate) : '-' }}</td>
                        <td class="text-right">{{ rupiah(inv.total) }}</td>
                        <td class="text-right font-semibold">sisa {{ rupiah(inv.outstanding) }}</td>
                        <td><StatusBadge :status="inv.status" /></td>
                        <td class="text-right"><RouterLink class="btn-primary btn-sm" :to="{ name: 'purchase-invoice-detail', params: { id: inv.id } }">Bayar</RouterLink></td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            </template>
            <tr v-if="!list.length"><td colspan="9" class="py-10 text-center text-slate-400">Tidak ada hutang.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
