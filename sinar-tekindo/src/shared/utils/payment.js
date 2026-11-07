export function sumPayments(payments) {
  return (payments || []).reduce((acc, p) => acc + Number(p.amount || 0), 0)
}

export function computePaymentStatus(total, paid) {
  const t = Number(total || 0)
  const p = Number(paid || 0)
  if (p <= 0) return 'belum'
  if (p < t) return 'dp'
  return 'lunas'
}

export function outstanding(total, paid) {
  return Math.max(Number(total || 0) - Number(paid || 0), 0)
}
