<script setup>
import { konfirmasi } from '@/shared/composables/useToast'
import { computed } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import DataTable from '@/shared/components/DataTable.vue'
import { db } from '@/services/db'
import { deleteBillingLetter, customerOf } from '@/services/sales'
import { rupiah, tanggal } from '@/shared/utils/format'
import { useToast } from '@/shared/composables/useToast'

const toast = useToast()

const letters = computed(() =>
  db.billingLetters.map((l) => ({
    ...l,
    customerName: customerOf(l)?.name || '-',
    jumlahInvoice: l.invoices.length,
  })),
)

const letterColumns = [
  { key: 'letterNo', label: 'No. Surat Tagihan' },
  { key: 'customerName', label: 'Customer' },
  { key: 'issuedAt', label: 'Tanggal', raw: (r) => r.issuedAt },
  { key: 'jumlahInvoice', label: 'Jumlah Invoice', align: 'right' },
  { key: 'total', label: 'Total Tagihan', align: 'right', raw: (r) => r.total },
  { key: 'aksi', label: '' },
]

async function hapus(row) {
  if (!(await konfirmasi(`Hapus surat tagihan ${row.letterNo}?`))) return
  deleteBillingLetter(row.id)
  toast.success('Surat tagihan dihapus.')
}
</script>

<template>
  <div>
    <PageHeader title="Surat Tagihan" subtitle="Daftar surat tagihan yang pernah dibuat. Surat baru dibuat dari tombol Surat Tagihan di baris invoice pada halaman Piutang.">
      <template #actions>
        <RouterLink class="btn-primary" :to="{ name: 'receivables' }">Buka Piutang</RouterLink>
      </template>
    </PageHeader>

    <div>
      <DataTable :columns="letterColumns" :rows="letters" search-placeholder="Cari surat tagihan..." empty-text="Belum ada surat tagihan.">
        <template #cell-letterNo="{ row }">
          <RouterLink class="font-medium text-brand-600 hover:underline" :to="{ name: 'billing-letter-detail', params: { id: row.id } }">{{ row.letterNo }}</RouterLink>
        </template>
        <template #cell-issuedAt="{ row }">{{ tanggal(row.issuedAt) }}</template>
        <template #cell-total="{ row }">{{ rupiah(row.total) }}</template>
        <template #cell-aksi="{ row }">
          <div class="flex justify-end gap-1">
            <RouterLink class="btn-secondary btn-sm" :to="{ name: 'billing-letter-detail', params: { id: row.id } }">Buka / Cetak</RouterLink>
            <button class="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" @click="hapus(row)">Hapus</button>
          </div>
        </template>
      </DataTable>
    </div>
  </div>
</template>
