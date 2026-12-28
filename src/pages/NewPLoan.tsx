import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { useLeaveTab, useTabDirty } from '../lib/tabs'
import RegisterProgress from '../components/RegisterProgress'
import { CustomerPicker } from '../components/SaleLines'
import { Button, ErrorBox, Field, Input, PageHeader, Select, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { usePaymentMethods } from '../lib/catalog'
import { fmtDate, money } from '../lib/format'
import { useAfterStamp, withMinTime } from '../lib/registerProgress'
import type { ApiResponse, Customer } from '../lib/types'

interface Info {
  customer_id: number; name: string | null; dni: string | null; codmod: string | null; agreement: string | null
  income: string | null; net_income: string | null; credit_limit: string | null; condition_code: string | null
  active_loans: number; active_debt: string; pending_requests: number; suggested_payment_day: number; suggested_rate: string
}
interface Quote { interest_total: string; total_amount: string; monthly_installment: string; rows: { num: number; due_date: string; capital: string; interest: string; total: string }[] }

export default function NewPLoan() {
  const nav = useLeaveTab()
  const qc = useQueryClient()
  const methods = usePaymentMethods()
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [f, setF] = useState({ amount: '', rate: '17', count: '1', day: '30', grace: '0', method: '1', bank: '', account: '', note: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }))

  const info = useQuery({
    queryKey: ['ploans', 'customer', customer?.id],
    queryFn: () => api<ApiResponse<Info>>(`/ploans/customer/${customer!.id}`).then((r) => {
      setF((s) => ({ ...s, day: String(r.data.suggested_payment_day), rate: String(Number(r.data.suggested_rate)) }))
      return r.data
    }),
    enabled: !!customer,
  })
  const quoteBody = useDebounced({ amount: f.amount, interest_rate: f.rate, installment_count: Number(f.count), payment_day: Number(f.day), grace_period: Number(f.grace || 0) })
  const valid = Number(quoteBody.amount) > 0 && quoteBody.installment_count >= 1 && quoteBody.payment_day >= 1 && quoteBody.payment_day <= 31 && quoteBody.interest_rate !== ''
  const quote = useQuery({
    queryKey: ['ploans', 'quote', quoteBody],
    queryFn: () => api<ApiResponse<Quote>>('/ploans/quote', { method: 'POST', body: quoteBody }).then((r) => r.data),
    enabled: valid,
  })
  // La animación espera a la respuesta; al confirmar se ve el sello un momento y recién se abre el préstamo
  const afterStamp = useAfterStamp()
  const save = useMutation({
    mutationFn: () => withMinTime(api<ApiResponse<{ id: number }>>('/ploans', {
      method: 'POST',
      body: { customer_id: customer!.id, paymentmethod_id: Number(f.method), amount: f.amount, interest_rate: f.rate,
        installment_count: Number(f.count), payment_day: Number(f.day), grace_period: Number(f.grace || 0),
        deposit_bank: f.bank || null, deposit_account: f.account || null, observation: f.note || null },
    })),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['ploans'] })
      afterStamp(() => nav(`/prestamos?ver=${r.data.id}`))
    },
  })
  useTabDirty(customer !== null || f.amount !== '')
  const i = info.data
  const overLimit = i?.credit_limit != null && Number(i.credit_limit) > 0 && Number(f.amount) > Number(i.credit_limit)

  return (
    <>
      <PageHeader title="Nuevo préstamo personal" subtitle="Se registra pendiente; un responsable lo aprueba y recién ahí se genera el cronograma." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_23.75rem]">
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
            <h2 className="mb-2 text-sm font-semibold">Socio</h2>
            {!customer ? <CustomerPicker onPick={setCustomer} /> : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{customer.name}</span>
                  <span className="font-mono text-xs text-slate-500">DNI {customer.dni ?? '—'}{customer.codmod ? ` · CODMOD ${customer.codmod}` : ''} · {customer.agreement ?? 'sin convenio'}</span>
                  <button className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-100" onClick={() => setCustomer(null)} aria-label="Cambiar socio"><X size={16} /></button>
                </div>
                {i && (
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <div><dt className="text-xs text-slate-500">Ingresos</dt><dd className="font-medium">{i.income ? money(i.income) : '—'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Liquidez (neto)</dt><dd className="font-medium">{i.net_income ? money(i.net_income) : '—'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Límite de crédito</dt><dd className="font-medium">{i.credit_limit ? money(i.credit_limit) : '—'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Condición</dt><dd className="font-medium">{i.condition_code ?? '—'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Préstamos vigentes</dt><dd className="font-medium">{i.active_loans} · debe {money(i.active_debt)}</dd></div>
                  </dl>
                )}
                {i && i.pending_requests > 0 && (
                  <p className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"><TriangleAlert size={15} /> Ya tiene {i.pending_requests} préstamo(s) pendiente(s) de aprobación.</p>
                )}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
            <h2 className="mb-3 text-sm font-semibold">Datos del préstamo</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Monto otorgado (S/) *"><Input inputMode="decimal" value={f.amount} onChange={set('amount')} placeholder="0.00" /></Field>
              <Field label="% interés (simple) *"><Input inputMode="decimal" value={f.rate} onChange={set('rate')} /></Field>
              <Field label="Nº de cuotas *"><Input type="number" min={1} max={60} value={f.count} onChange={set('count')} /></Field>
              <Field label="Día de pago *"><Input type="number" min={1} max={31} value={f.day} onChange={set('day')} /></Field>
              <Field label="Periodo de gracia (meses)"><Input type="number" min={0} max={12} value={f.grace} onChange={set('grace')} /></Field>
              <Field label="Modo de pago *">
                <Select value={f.method} onChange={set('method')}>{methods.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
              </Field>
              <Field label="Banco (desembolso)"><Input value={f.bank} onChange={set('bank')} /></Field>
              <Field label="Nº de cuenta"><Input value={f.account} onChange={set('account')} /></Field>
              <Field label="Observaciones" className="sm:col-span-3"><Input value={f.note} onChange={set('note')} maxLength={1000} /></Field>
            </div>
            {overLimit && <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"><TriangleAlert size={15} /> El monto supera su límite de crédito ({money(i!.credit_limit)}).</p>}
          </section>
          <ErrorBox error={save.error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => nav('/prestamos')}>Cancelar</Button>
            <Button disabled={!customer || !valid || !quote.data || save.isPending || save.isSuccess} onClick={() => save.mutate()}>
              {save.isPending ? 'Registrando…' : 'Registrar préstamo'}
            </Button>
          </div>
        </div>

        <aside className="h-fit rounded-xl border border-slate-200 bg-surface p-4 shadow-card lg:sticky lg:top-4">
          <h2 className="mb-2 text-sm font-semibold">Cronograma estimado</h2>
          {!quote.data ? <p className="text-sm text-slate-500">Ingresa monto, interés y cuotas.</p> : (
            <>
              <dl className="mb-3 grid grid-cols-3 gap-2 text-sm">
                <div><dt className="text-xs text-slate-500">Cuota</dt><dd className="font-semibold">{money(quote.data.monthly_installment)}</dd></div>
                <div><dt className="text-xs text-slate-500">Interés</dt><dd className="font-semibold">{money(quote.data.interest_total)}</dd></div>
                <div><dt className="text-xs text-slate-500">Total</dt><dd className="font-semibold">{money(quote.data.total_amount)}</dd></div>
              </dl>
              <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase"><tr><th className="py-1">Nº</th><th>Vence</th><th className="text-right">Cuota</th></tr></thead>
                  <tbody>{quote.data.rows.map((r) => <tr key={r.num} className="border-t border-slate-100"><td className="py-1">{r.num}</td><td>{fmtDate(r.due_date)}</td><td className="text-right tabular-nums">{money(r.total)}</td></tr>)}</tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-slate-500">Fechas si se aprueba hoy; al aprobar se recalculan desde ese día.</p>
            </>
          )}
        </aside>
      </div>
      {(save.isPending || save.isSuccess) && (
        <RegisterProgress done={save.isSuccess} what="préstamo" customer={customer?.name ?? ''}
          details={[money(f.amount), `${f.count} ${Number(f.count) === 1 ? 'cuota' : 'cuotas'}`]}
          saving="Guardando la solicitud de préstamo" opening="Queda pendiente de aprobación · abriendo…" />
      )}
    </>
  )
}
