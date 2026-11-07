<script setup>
import PageHeader from '@/shared/components/PageHeader.vue'
import StatCard from '@/shared/components/StatCard.vue'
import StatusBadge from '@/shared/components/StatusBadge.vue'
import { useMetrics } from './metrics'
import { company, features } from '@/config/company'
import { rupiah, tanggal } from '@/shared/utils/format'

const m = useMetrics()
</script>

<template>
  <div>
    <PageHeader title="Dashboard Owner" :subtitle="'Ringkasan kinerja ' + company.name" />

    <div class="grid gap-4 sm:grid-cols-2" :class="features.purchasing ? 'xl:grid-cols-3' : 'xl:grid-cols-4'">
      <StatCard label="Omzet (Invoice)" :value="rupiah(m.totalSales.value)" />
      <StatCard label="Margin" :value="rupiah(m.margin.value.margin)" :hint="m.marginHint.value" />
      <StatCard label="Piutang Berjalan" :value="rupiah(m.totalReceivable.value)" />
      <StatCard v-if="features.purchasing" label="Belanja Supplier" :value="rupiah(m.totalPurchase.value)" />
      <StatCard v-if="features.purchasing" label="Hutang Berjalan" :value="rupiah(m.totalPayable.value)" />
      <StatCard v-if="features.inventoryItems" label="Nilai Stok" :value="rupiah(m.stockValue.value)" />
      <StatCard v-if="!features.purchasing" label="Order Berjalan" :value="rupiah(m.openOrderValue.value)" :hint="m.openOrders.value.length + ' sales order open'" />
    </div>

    <div class="mt-4 card">
      <div class="border-b border-slate-200 px-5 py-4">
        <h2 class="text-sm font-semibold text-slate-800">Invoice Jatuh Tempo</h2>
        <p class="text-xs text-slate-500">Perlu perhatian untuk penagihan.</p>
      </div>
      <div class="table-wrap">
        <table class="tbl">
          <thead><tr><th>No. Invoice</th><th>Customer</th><th>Jatuh Tempo</th><th class="text-right">Sisa Tagihan</th><th>Status</th></tr></thead>
          <tbody>
            <tr v-for="inv in m.overdueInvoices.value" :key="inv.id">
              <td class="font-medium text-slate-700">{{ inv.invoiceNo }}</td>
              <td>{{ inv.customerName }}</td>
              <td class="text-rose-600">{{ tanggal(inv.dueDate) }}</td>
              <td class="text-right">{{ rupiah(inv.outstanding) }}</td>
              <td><StatusBadge :status="inv.status" /></td>
            </tr>
            <tr v-if="!m.overdueInvoices.value.length"><td colspan="5" class="py-10 text-center text-slate-400">Tidak ada invoice yang lewat jatuh tempo.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
