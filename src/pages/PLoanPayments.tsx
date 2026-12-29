import { useState } from 'react'
import Grid from '../components/Grid'
import { PageHeader } from '../components/ui'
import { useAgreements, usePaymentMethods } from '../lib/catalog'
import { fmtDate, money } from '../lib/format'
import { useGrid, type GridCol } from '../lib/useGrid'
import { PLoanView, StatusPill, type PLoanPayment } from './PLoans'

const COLUMNS: GridCol<PLoanPayment>[] = [
  { key: 'date', label: 'Fecha', filter: { kind: 'dates', from: 'date_from', to: 'date_to' }, cell: (p) => <span className="whitespace-nowrap tabular-nums">{p.record_date ? fmtDate(p.record_date) : '—'}</span> },
  { key: 'doc_number', label: 'DNI', filter: { kind: 'text', param: 'doc_number', numeric: true }, cell: (p) => <span className="font-mono text-xs">{p.doc_number ?? '—'}</span> },
  { key: 'customer_name', label: 'Cliente', title: true, filter: { kind: 'text', param: 'customer_name' }, cell: (p) => <span className="font-medium text-slate-800">{p.customer_name ?? '—'}</span> },
  { key: 'agreement', label: 'Convenio', cell: (p) => <span className="text-xs">{p.agreement ?? '—'}</span> },
  { key: 'loan_code', label: 'Préstamo', filter: { kind: 'text', param: 'loan_code' }, cell: (p) => <span className="font-mono text-xs">{p.loan_code ?? '—'}</span> },
  { key: 'receipt', label: 'Recibo', hidden: true, filter: { kind: 'text', param: 'receipt' }, cell: (p) => <span className="font-mono text-xs">{p.receipt_number ?? '—'}</span> },
  { key: 'paymentmethod', label: 'Modo', cell: (p) => <span className="text-xs">{p.paymentmethod ?? '—'}</span> },
  { key: 'installments', label: 'Cuotas', sort: false, cell: (p) => p.installments ?? '—' },
  { key: 'amount', label: 'Monto', align: 'right', filter: { kind: 'range', min: 'amount_min', max: 'amount_max' }, cell: (p) => <span className="font-medium whitespace-nowrap">{money(p.amount)}</span> },
  {
    key: 'state', label: 'Estado', filter: { kind: 'list', param: 'payment_status', options: ['Pago total', 'Pago parcial'].map((v) => ({ value: v, label: v })) },
    cell: (p) => <StatusPill value={p.status} />,
  },
  { key: 'responsible', label: 'Responsable', filter: { kind: 'text', param: 'responsible' }, cell: (p) => p.responsible_name ?? '—' },
]

export default function PLoanPayments() {
  const agreements = useAgreements()
  const methods = usePaymentMethods()
  const [viewing, setViewing] = useState<number | null>(null)
  const g = useGrid<PLoanPayment>({
    id: 'ploan-payments', queryKey: ['ploans', 'payments'], path: '/ploans/payments', columns: COLUMNS, sort: '-date', period: 'date',
    quick: [
      { key: 'agreement_id', label: 'Convenio', filter: { kind: 'list', param: 'agreement_id', options: (agreements.data ?? []).map((a) => ({ value: String(a.id), label: a.shortname ?? a.name })), all: 'Todos los convenios' } },
      { key: 'method', label: 'Modo de pago', filter: { kind: 'list', param: 'paymentmethod_id', options: (methods.data ?? []).map((m) => ({ value: String(m.id), label: m.name })), all: 'Todos los modos' } },
    ],
  })
  return (
    <>
      <PageHeader title="Pagos de préstamos" />
      <Grid g={g} label="Pagos de préstamos" noun={['pago', 'pagos']} placeholder="DNI, nombre, código de préstamo o recibo" onOpen={(p) => p.loan_id && setViewing(p.loan_id)}
        openHint="Ver el préstamo" empty="Todavía no hay pagos." />
      {viewing !== null && <PLoanView id={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
