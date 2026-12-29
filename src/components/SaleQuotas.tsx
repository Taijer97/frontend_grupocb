import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../lib/api'
import { usePaymentMethods } from '../lib/catalog'
import { fmtDate, isoDate, money } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { toast } from '../lib/toast'
import type { ApiResponse, Sale } from '../lib/types'
import { Button, ConfirmDialog, ErrorBox, Field, Input, Modal, Select } from './ui'

type Quota = Sale['installments'][number]

/** Lo que falta cobrar de una factura al crédito. */
export function DueBadge({ amount, date }: { amount: string; date: string | null }) {
  if (!date) return null
  const late = date < isoDate()
  return <span title={`${late ? 'Venció' : 'Vence'} el ${fmtDate(date)}`} className={`inline-block rounded px-1.5 py-px text-[0.6875rem] font-semibold whitespace-nowrap ${late ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>
    {late ? 'Vencida' : 'Por cobrar'} · {money(amount)}</span>
}

/** En el detalle de una venta con factura al crédito: sus cuotas y el cobro de cada una. */
export function SaleQuotas({ sale }: { sale: Sale }) {
  const qc = useQueryClient()
  const can = useCan()
  const methods = usePaymentMethods()
  const [paying, setPaying] = useState<Quota | null>(null)
  const [undoing, setUndoing] = useState<Quota | null>(null)
  const [date, setDate] = useState(isoDate)
  const [method, setMethod] = useState('2')
  const done = (s: Sale) => { qc.setQueryData(['sale', sale.id], s); void qc.invalidateQueries({ queryKey: ['sales'] }) }
  const url = (q: Quota) => `/sales/${sale.id}/installments/${q.id}/pay`
  const pay = useMutation({
    mutationFn: (q: Quota) => api<ApiResponse<Sale>>(url(q), { method: 'POST', body: { date, paymentmethod_id: Number(method) } }).then((r) => r.data),
    onSuccess: (s, q) => { done(s); setPaying(null); toast.success(`Cuota ${q.num} cobrada`) },
  })
  const undo = useMutation({
    mutationFn: (q: Quota) => api<ApiResponse<Sale>>(url(q), { method: 'DELETE' }).then((r) => r.data),
    onSuccess: (s, q) => { done(s); toast.success(`La cuota ${q.num} vuelve a estar por cobrar`) },
    onSettled: () => setUndoing(null),
  })
  if (!sale.installments.length) return null
  return (
    <section className="rounded-lg border border-slate-200 p-3">
      <h3 className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Cuotas de la factura <span className="normal-case"><DueBadge amount={sale.due_amount} date={sale.due_date} /></span></h3>
      <ErrorBox error={undo.error} />
      <ul className="divide-y divide-slate-100">
        {sale.installments.map((q) => (
          <li key={q.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
            <span className="w-16 text-slate-500">Cuota {q.num}</span><b className="tabular-nums">{money(q.amount)}</b>
            <span className={`text-xs ${!q.paid_date && q.date < isoDate() ? 'text-rose-700' : 'text-slate-500'}`}>{q.paid_date ? `Cobrada el ${fmtDate(q.paid_date)} · ${q.paid_method} · ${q.paid_by}` : `${q.date < isoDate() ? 'Venció' : 'Vence'} el ${fmtDate(q.date)}`}</span>
            <span className="ml-auto">
              {!q.paid_date ? can([UI.ventaFactura], 'add') && <Button variant="secondary" onClick={() => { pay.reset(); setDate(isoDate()); setPaying(q) }}>Registrar cobro</Button>
                : can([UI.ventaFactura], 'delete') && <Button variant="ghost" onClick={() => setUndoing(q)}>Deshacer</Button>}
            </span>
          </li>
        ))}
      </ul>
      <Modal open={!!paying} title={paying ? `Cobrar la cuota ${paying.num}` : ''} onClose={() => !pay.isPending && setPaying(null)}
        footer={<><Button variant="secondary" disabled={pay.isPending} onClick={() => setPaying(null)}>Cancelar</Button><Button type="submit" form="quota-form" disabled={pay.isPending}>{pay.isPending ? 'Guardando…' : 'Registrar cobro'}</Button></>}>
        {paying && <form id="quota-form" className="space-y-3 text-sm" onSubmit={(e) => { e.preventDefault(); pay.mutate(paying) }}>
          <ErrorBox error={pay.error} />
          <p>{sale.cus_name} · {sale.number} · <b>{money(paying.amount)}</b></p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Fecha del cobro *"><Input type="date" required min={sale.date} max={isoDate()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Forma de pago *"><Select value={method} onChange={(e) => setMethod(e.target.value)}>{methods.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
          </div>
        </form>}
      </Modal>
      <ConfirmDialog open={!!undoing} busy={undo.isPending} onCancel={() => setUndoing(null)} onConfirm={() => undoing && undo.mutate(undoing)} confirmLabel="Deshacer cobro"
        message={undoing ? `El cobro de la cuota ${undoing.num} por ${money(undoing.amount)} quedará anulado y la cuota volverá a estar por cobrar.` : ''} />
    </section>
  )
}
