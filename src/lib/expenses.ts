import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import { money } from './format'
import type { ApiList } from './types'

/** Gastos de oficina por sede (módulo «Gastos»). */

export interface ExpenseCategory { id: number; name: string; active: boolean; position: number }

export interface Expense {
  id: number
  store_id: number
  store_name: string
  category_id: number
  category: string
  date: string
  description: string
  amount: string
  voucher_type: VoucherType
  voucher_number: string | null
  payee: string | null
  payee_doc: string | null
  payment_method: PayMethod
  note: string | null
  add_by: string | null
  add_time: string
  upd_by: string | null
  upd_time: string | null
  voided: boolean
  void_reason: string | null
  void_by: string | null
  void_time: string | null
  mode: WorkMode
  move_id: number | null // reposición o cierre de caja que lo incluye: ya no se cambia
}

/** Cómo trabaja la sede: rinde el mes y se le reembolsa, o gasta de un fondo que se repone. */
export type WorkMode = 'REEMBOLSO' | 'CAJA'
export interface PettyMove {
  id: number
  store_id: number
  store_name: string
  type: string
  status: 'PENDIENTE' | 'HECHO' | 'OBSERVADO'
  amount: string
  date: string | null
  method: PayMethod | null
  reference: string | null
  note: string | null
  observation: string | null
  add_by: string | null
  add_time: string
  decided_by: string | null
  decided_time: string | null
}
export interface PettyMoveDetail extends PettyMove { expenses: Expense[] }
export interface PettyBox {
  store_id: number
  store_name: string
  mode: WorkMode
  fund: string
  opened_on: string | null
  balance: string
  to_replenish: string
  to_replenish_count: number
  pending: PettyMove | null
  observed: PettyMove | null
  count: CashCount | null // último arqueo de esta caja
}
/** Arqueo: dinero contado frente al saldo. `difference` positiva sobra, negativa falta. */
export interface CashCount {
  id: number
  store_id: number
  status: 'CUADRADO' | 'PENDIENTE' | 'AJUSTADO' | 'MANTENIDO' | 'REEMPLAZADO'
  expected: string
  counted: string
  difference: string
  digital: string
  detail: Record<string, number>
  note: string | null
  add_by: string | null
  add_time: string
  decision_note: string | null
  decided_by: string | null
  decided_time: string | null
}
export const COINS = ['200', '100', '50', '20', '10', '5', '2', '1', '0.50', '0.20', '0.10'] // igual que en petty_cash.py
export const COUNT_STATUS: Record<CashCount['status'], string> = {
  CUADRADO: 'Cuadrado', PENDIENTE: 'Espera al gerente', AJUSTADO: 'Saldo ajustado', MANTENIDO: 'Saldo sin cambios', REEMPLAZADO: 'Se volvió a contar',
}
export const diffText = (d: string | number) => {
  const n = Number(d)
  return n === 0 ? 'Cuadra' : `${n < 0 ? 'Faltan' : 'Sobran'} ${money(Math.abs(n))}`
}
export interface KardexRow {
  kind: 'MOVIMIENTO' | 'GASTO'
  id: number
  at: string
  date: string | null
  type: string
  detail: string
  by: string | null
  amount: string
  balance: string
}
export const MOVE_TYPES: Record<string, string> = {
  APERTURA: 'Apertura de la caja', AUMENTO: 'Aumento del fondo', REDUCCION: 'Reducción del fondo', REPOSICION: 'Reposición', AJUSTE: 'Ajuste por arqueo', CIERRE: 'Cierre: saldo devuelto',
}
/** Queda la cuarta parte del fondo o menos. */
export const isLow = (b: PettyBox) => b.mode === 'CAJA' && Number(b.balance) <= Number(b.fund) / 4

export const usePettyCash = () =>
  useQuery({ queryKey: ['petty-cash'], queryFn: () => api<ApiList<PettyBox> & { is_manager: boolean }>('/petty-cash') })

/** Refresca todo lo que depende de los gastos (listas, reporte, rendiciones y caja chica). */
export function useExpensesChanged() {
  const qc = useQueryClient()
  return () => { for (const k of ['expenses', 'expense-report', 'expense-periods', 'petty-cash']) qc.invalidateQueries({ queryKey: [k] }) }
}

export interface ExpenseList extends ApiList<Expense> { amount: string }

export interface ReportGroup { name: string; amount: string; count: number }
export interface ExpenseReport {
  date_from: string
  date_to: string
  store_name: string | null
  amount: string
  count: number
  voided_count: number
  by_category: ReportGroup[]
  stores: { store_id: number; store_name: string; amount: string; count: number; categories: ReportGroup[]; items: Expense[] }[]
  period: ExpensePeriod | null // rendición, si el reporte es de un mes completo de una sede
}

/** Rendición mensual de gastos de una sede: se envía al gerente, la observa o la reembolsa y cierra. */
export type PeriodStatus = 'ABIERTA' | 'ENVIADA' | 'OBSERVADA' | 'CERRADA'
export interface ExpensePeriod {
  id: number | null
  store_id: number
  store_name: string
  year: number
  month: number
  status: PeriodStatus
  amount: string
  count: number
  sent_amount: string | null
  sent_by: string | null
  sent_time: string | null
  observation: string | null
  observed_by: string | null
  observed_time: string | null
  reimbursed_amount: string | null
  reimbursed_date: string | null
  reimbursed_method: PayMethod | null
  reimbursed_ref: string | null
  closed_by: string | null
  closed_time: string | null
  note: string | null
}
export interface PeriodList extends ApiList<ExpensePeriod> { is_manager: boolean }

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const monthName = (y: number, m: number) => `${MONTHS[m - 1]} ${y}`
export const PERIOD_STATUS: Record<PeriodStatus, { label: string; cls: string }> = {
  ABIERTA: { label: 'Abierta', cls: 'bg-slate-100 text-slate-700' },
  ENVIADA: { label: 'Enviada a revisión', cls: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300' },
  OBSERVADA: { label: 'Observada', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' },
  CERRADA: { label: 'Reembolsada · cerrada', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' },
}
/** Primer y último día del mes (para el reporte de la rendición). */
export function monthBounds(y: number, m: number) {
  const p = (n: number) => String(n).padStart(2, '0')
  return { from: `${y}-${p(m)}-01`, to: `${y}-${p(m)}-${p(new Date(y, m, 0).getDate())}` }
}

export type VoucherType = 'BOLETA' | 'FACTURA' | 'RECIBO' | 'TICKET' | 'SIN'
export type PayMethod = 'EFECTIVO' | 'TRANSFERENCIA' | 'YAPE/PLIN' | 'TARJETA'

export const VOUCHER_TYPES: [VoucherType, string][] = [
  ['BOLETA', 'Boleta'], ['FACTURA', 'Factura'], ['RECIBO', 'Recibo'], ['TICKET', 'Ticket'], ['SIN', 'Sin comprobante'],
]
export const PAY_METHODS: [PayMethod, string][] = [
  ['EFECTIVO', 'Efectivo'], ['TRANSFERENCIA', 'Transferencia'], ['YAPE/PLIN', 'Yape / Plin'], ['TARJETA', 'Tarjeta'],
]
export const voucherText = (e: Pick<Expense, 'voucher_type' | 'voucher_number'>) =>
  e.voucher_type === 'SIN' ? 'Sin comprobante' : `${VOUCHER_TYPES.find(([v]) => v === e.voucher_type)?.[1] ?? e.voucher_type}${e.voucher_number ? ` ${e.voucher_number}` : ''}`

export const useExpenseCategories = () =>
  useQuery({ queryKey: ['expense-categories'], queryFn: () => api<ApiList<ExpenseCategory>>('/expense-categories').then((r) => r.data), staleTime: 300_000 })

/** Fechas por defecto: del 1.º del mes a hoy (zona local). */
export function monthRange(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  const today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  return { from: `${today.slice(0, 8)}01`, to: today }
}
