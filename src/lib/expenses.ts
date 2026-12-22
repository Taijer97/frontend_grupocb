import { useQuery } from '@tanstack/react-query'
import { api } from './api'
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
  ABIERTA: { label: 'Abierta', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300' },
  ENVIADA: { label: 'Enviada al gerente', cls: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300' },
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
