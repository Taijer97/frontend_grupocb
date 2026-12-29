/** Cuotas mensuales de un contrato o de una factura al crédito. */
export interface Quota { date: string; amount: string }

const cents = (v: string) => Math.round(Number(v || 0) * 100)
const text = (c: number) => (c / 100).toFixed(2)

/** Fecha + n meses; si el día no existe en ese mes se usa el último (como DATE_ADD de MySQL). */
export function addMonths(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number)
  const target = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, last))
  return target.toISOString().slice(0, 10)
}

/** Cuotas mensuales iguales; la última absorbe los céntimos que sobran. */
export function schedule(totalCents: number, n: number, first: string): Quota[] {
  if (n < 1 || !first || totalCents <= 0) return []
  const each = Math.floor(totalCents / n)
  return Array.from({ length: n }, (_, k) => ({ date: addMonths(first, k), amount: text(k === n - 1 ? totalCents - each * (n - 1) : each) }))
}

/** Forma de pago de una factura. `custom`: cuotas corregidas a mano; sin ellas se reparten iguales. */
export interface Terms { credit: boolean; initial: string; n: string; first: string; custom: Quota[] | null }
export const newTerms = (today: string): Terms => ({ credit: false, initial: '', n: '1', first: addMonths(today, 1), custom: null })
export const MAX_QUOTAS = 60

export const termRows = (t: Terms, totalCents: number): Quota[] =>
  !t.credit ? [] : t.custom ?? schedule(totalCents - cents(t.initial), Math.min(MAX_QUOTAS, Number(t.n) || 0), t.first)

/** Qué falta corregir; null si está bien. `base`: la fecha de la factura. */
export function termProblem(t: Terms, totalCents: number, base: string): string | null {
  if (!t.credit || totalCents <= 0) return null
  const rows = termRows(t, totalCents)
  const pending = totalCents - cents(t.initial)
  if (pending <= 0) return 'Lo que paga hoy debe ser menos que el total: si paga todo, es al contado'
  if (!rows.length) return 'Escribe cuántas cuotas son y cuándo vence la primera'
  if (rows.some((r) => !r.date || cents(r.amount) <= 0)) return 'Cada cuota necesita fecha y monto'
  if (rows[0].date <= base) return 'La primera cuota debe vencer después de la fecha de la factura'
  if (rows.some((r, i) => i > 0 && r.date <= rows[i - 1].date)) return 'Las fechas de las cuotas deben ir en orden y no repetirse'
  const sum = rows.reduce((s, r) => s + cents(r.amount), 0)
  return sum === pending ? null : `Las cuotas suman S/ ${text(sum)} y deben sumar S/ ${text(pending)}`
}
