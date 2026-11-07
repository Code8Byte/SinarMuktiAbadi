export const ROLES = {
  admin: 'Administrator',
  owner: 'Owner',
}

export const CAPABILITIES = [
  'user.manage',
  'customer.manage',
  'supplier.manage',
  'item.manage',
  'purchase.invoice.manage',
  'purchase.payment.record',
  'so.view', 'so.create', 'so.edit', 'so.cancel',
  'sj.manage',
  'invoice.view', 'invoice.create', 'invoice.edit',
  'receivable.record',
  'billing.manage',
  'report.view',
]

const ROLE_CAPABILITIES = {
  admin: CAPABILITIES,
  // Owner hanya melihat: angka-angka rekap, SO dan invoice. Tidak input apa pun.
  owner: ['report.view', 'so.view', 'invoice.view'],
}

export function capabilitiesFor(role) {
  return ROLE_CAPABILITIES[role] || []
}
