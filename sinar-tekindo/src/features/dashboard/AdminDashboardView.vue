<script setup>
import PageHeader from '@/shared/components/PageHeader.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import { useMetrics } from './metrics'
import { company } from '@/config/company'
import { rupiah, tanggal } from '@/shared/utils/format'

const m = useMetrics()

function hariTelat(dueDate) {
  const ms = Date.now() - new Date(dueDate + 'T00:00:00').getTime()
  return Math.max(Math.floor(ms / 86400000), 0)
}
</script>

<template>
  <div>
    <PageHeader title="Dashboard" :subtitle="company.name + ' · yang perlu ditindaklanjuti'" />

    <div class="card">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-rose-700">Telat Bayar</h2>
        <p class="text-xs text-slate-500">Invoice tempo yang sudah lewat jatuh tempo.</p>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>No. Invoice</th><th>Customer</th><th>Jatuh Tempo</th><th class="text-right">Telat</th><th class="text-right">Sisa Tagihan</th><th></th></tr></thead>
          <tbody>
            <tr v-for="inv in m.overdueInvoices.value" :key="inv.id">
              <td>
                <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-invoice-detail', params: { id: inv.id } }">{{ inv.invoiceNo }}</RouterLink>
              </td>
              <td>{{ inv.customerName }}</td>
              <td class="text-rose-600">{{ tanggal(inv.dueDate) }}</td>
              <td class="text-right text-rose-600">{{ hariTelat(inv.dueDate) }} hari</td>
              <td class="text-right font-medium">{{ rupiah(inv.outstanding) }}</td>
              <td><StatusBadge :status="inv.status" /></td>
            </tr>
            <tr v-if="!m.overdueInvoices.value.length"><td colspan="6" class="py-10 text-center text-slate-400">Tidak ada yang telat bayar.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="mt-4 card">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">Belum Bayar</h2>
        <p class="text-xs text-slate-500">Invoice yang belum lunas dan belum lewat jatuh tempo.</p>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>No. Invoice</th><th>Customer</th><th>Tanggal</th><th>Jatuh Tempo</th><th class="text-right">Sisa Tagihan</th><th></th></tr></thead>
          <tbody>
            <tr v-for="inv in m.dueSoonInvoices.value" :key="inv.id">
              <td>
                <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-invoice-detail', params: { id: inv.id } }">{{ inv.invoiceNo }}</RouterLink>
              </td>
              <td>{{ inv.customerName }}</td>
              <td>{{ tanggal(inv.invoiceDate) }}</td>
              <td>{{ inv.paymentType === 'cash' ? 'Cash' : tanggal(inv.dueDate) }}</td>
              <td class="text-right font-medium">{{ rupiah(inv.outstanding) }}</td>
              <td><StatusBadge :status="inv.status" /></td>
            </tr>
            <tr v-if="!m.dueSoonInvoices.value.length"><td colspan="6" class="py-10 text-center text-slate-400">Semua invoice sudah lunas.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="mt-4 card">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">Sales Order Belum Terpenuhi</h2>
        <p class="text-xs text-slate-500">Barang belum terkirim semua.</p>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>No. SO</th><th>Customer</th><th>Tanggal</th><th>Progres Kirim</th><th class="text-right">Sisa Qty</th><th class="text-right">Nilai Order</th></tr></thead>
          <tbody>
            <tr v-for="so in m.unfulfilledOrders.value" :key="so.id">
              <td>
                <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'sales-order-detail', params: { id: so.id } }">{{ so.soNo }}</RouterLink>
              </td>
              <td>{{ so.customerName }}</td>
              <td>{{ tanggal(so.orderDate) }}</td>
              <td>
                <div class="flex items-center gap-2">
                  <div class="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                    <div class="h-full rounded-full bg-brand-500" :style="{ width: so.percent + '%' }" />
                  </div>
                  <span class="text-xs text-slate-500">{{ so.percent }}%</span>
                </div>
              </td>
              <td class="text-right text-amber-600">{{ so.sisaQty }}</td>
              <td class="text-right font-medium">{{ rupiah(so.nilai) }}</td>
            </tr>
            <tr v-if="!m.unfulfilledOrders.value.length"><td colspan="6" class="py-10 text-center text-slate-400">Semua sales order sudah terkirim penuh.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
