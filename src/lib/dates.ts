/** Shared date helpers for invoice due dates and document defaults. */

export function paymentTermsDays(paymentTerms?: string | null) {
  if (!paymentTerms?.trim()) return 30
  const match = paymentTerms.match(/(\d{1,3})/)
  if (!match) return 30
  const days = Number(match[1])
  return Number.isFinite(days) && days >= 0 && days <= 365 ? days : 30
}

export function addDaysIso(isoDate: string, days: number) {
  const base = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(base.getTime())) return ''
  base.setDate(base.getDate() + days)
  return base.toISOString().slice(0, 10)
}

export function defaultDueDate(invoiceDate: string, paymentTerms?: string | null) {
  return addDaysIso(invoiceDate, paymentTermsDays(paymentTerms))
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10)
}
