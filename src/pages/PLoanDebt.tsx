import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, CalendarRange, Percent, Undo2 } from 'lucide-react'
import { useState } from 'react'
import RegisterProgress from '../components/RegisterProgress'
import { Button, ErrorBox, Field, Input, Modal, PageHeader, Select, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { useAgreements } from '../lib/catalog'
import { fmtDate, fmtDateTime, isoDate, money, monthOptions } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { useStamped } from '../lib/registerProgress'
import { toast } from '../lib/toast'
import type { ApiResponse } from '../lib/types'
import { PLoanView, StatusPill, type PLoanDetail } from './PLoans'
import { UndoDialog } from './PLoanMassDeferral'
import Grid from '../components/Grid'
import { useGrid, type GridCol } from '../lib/useGrid'

const HEAD = 'border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase'
const OPEN = ['Pendiente', 'Vencida', 'Pagada parcialmente']

interface DebtLoan {
  id: number; code: string | null; doc_number: string | null; customer_name: string | null; agreement: string | null
  record_status: string | null; balance: string; open_count: number; overdue_count: number; overdue_amount: string
  next_due: string; deferred_count: number
}
interface HistoryRow {
  id: number; loan_id: number | null; loan_code: string | null; customer_name: string | null; doc_number: string | null
  type: string | null; correlative: string | null; batch: boolean; installments: string | null; restructured_amount: string
  new_amount: string; record_date: string | null; responsible_name: string | null; note: string | null; active: boolean
  undone_by: string | null; undone_at: string | null; undone_reason: string | null
}
interface Plan {
  balance: string; capital: string; interest: string; new_total: string; replaced: number[]
  rows: { num: number; due_date: string; capital: string; interest: string; total: string }[]
}

/** Préstamos › Gestionar deuda: aplazar, reprogramar o refinanciar un préstamo, y el historial para deshacer. */
export default function PLoanDebt() {
  const [tab, setTab] = useState<'loans' | 'history'>('loans')
  const [managing, setManaging] = useState<number | null>(null)
  return (
    <>
      <PageHeader title="Gestionar deuda" subtitle="Aplaza cuotas, reprograma el saldo o refinancia un préstamo personal" />
      <div role="tablist" className="mb-3 flex gap-1 border-b border-slate-200">
        {([['loans', 'Préstamos con deuda'], ['history', 'Historial']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'loans' ? <Loans onPick={setManaging} /> : <History />}
      {managing !== null && <Manage key={managing} id={managing} onClose={() => setManaging(null)} />}
    </>
  )
}

const LOAN_COLUMNS: GridCol<DebtLoan>[] = [
  { key: 'customer_name', label: 'Cliente', title: true, filter: { kind: 'text', param: 'customer_name' }, cell: (l) => <span className="font-medium text-slate-800">{l.customer_name ?? 'Cliente no vinculado'}</span> },
  { key: 'doc_number', label: 'DNI', filter: { kind: 'text', param: 'doc_number', numeric: true }, cell: (l) => <span className="font-mono text-xs">{l.doc_number ?? '—'}</span> },
  { key: 'agreement', label: 'Convenio', cell: (l) => <span className="text-xs">{l.agreement ?? '—'}</span> },
  { key: 'code', label: 'Préstamo', filter: { kind: 'text', param: 'code' }, cell: (l) => <span className="font-mono text-xs">{l.code ?? `#${l.id}`}</span> },
  { key: 'next_due', label: 'Cuota más antigua', filter: { kind: 'dates', from: 'next_due_from', to: 'next_due_to' }, cell: (l) => <span className="whitespace-nowrap tabular-nums">{fmtDate(l.next_due)}</span> },
  {
    key: 'overdue_amount', label: 'Vencido', align: 'right', filter: { kind: 'range', min: 'overdue_amount_min', max: 'overdue_amount_max' },
    cell: (l) => (l.overdue_count ? <span className="whitespace-nowrap text-red-700">{money(l.overdue_amount)}<span className="text-xs"> · {l.overdue_count} {l.overdue_count === 1 ? 'cuota' : 'cuotas'}</span></span> : <span className="text-slate-400">—</span>),
  },
  { key: 'balance', label: 'Saldo', align: 'right', filter: { kind: 'range', min: 'balance_min', max: 'balance_max' }, cell: (l) => <span className="font-medium whitespace-nowrap">{money(l.balance)}</span> },
  { key: 'deferred', label: 'Veces aplazado', align: 'right', sort: false, cell: (l) => l.deferred_count || '—' },
  { key: 'state', label: 'Estado', filter: { kind: 'list', param: 'record_status', options: ['En curso', 'Aplazado'].map((v) => ({ value: v, label: v })) }, cell: (l) => <StatusPill value={l.record_status} /> },
]

function Loans({ onPick }: { onPick: (id: number) => void }) {
  const agreements = useAgreements()
  const g = useGrid<DebtLoan>({
    id: 'ploan-debt', queryKey: ['ploans', 'debt'], path: '/ploans/debt/loans', columns: LOAN_COLUMNS, sort: 'next_due',
    quick: [
      { key: 'agreement_id', label: 'Convenio', filter: { kind: 'list', param: 'agreement_id', options: (agreements.data ?? []).map((a) => ({ value: String(a.id), label: a.shortname ?? a.name })), all: 'Todos los convenios' } },
      { key: 'overdue', label: 'Cuotas vencidas', filter: { kind: 'list', param: 'overdue', options: [{ value: 'true', label: 'Con cuotas vencidas' }], all: 'Al día y vencidos' } },
    ],
  })
  return <Grid g={g} label="Préstamos con deuda" noun={['préstamo', 'préstamos']} placeholder="DNI, código modular, nombre o código de préstamo" onOpen={(l) => onPick(l.id)}
    openHint="Gestionar la deuda" empty="No hay préstamos con deuda." />
}

function History() {
  const can = useCan()
  const qc = useQueryClient()
  const [viewing, setViewing] = useState<number | null>(null)
  const [undoing, setUndoing] = useState<HistoryRow | null>(null)
  const columns: GridCol<HistoryRow>[] = [
    { key: 'date', label: 'Fecha', filter: { kind: 'dates', from: 'date_from', to: 'date_to' }, cell: (r) => <span className="whitespace-nowrap tabular-nums">{fmtDateTime(r.record_date)}</span> },
    {
      key: 'type', label: 'Operación', title: true,
      cell: (r) => (
        <>
          {r.type}{r.batch && <span className="text-xs text-slate-500"> masivo</span>}
          {!r.active && <div className="text-xs">Deshecho{r.undone_by ? ` por ${r.undone_by}` : ''}{r.undone_reason ? `: ${r.undone_reason}` : ''}</div>}
          {r.note && <div className="text-xs text-slate-500">{r.note}</div>}
        </>
      ),
    },
    { key: 'customer_name', label: 'Cliente', filter: { kind: 'text', param: 'customer_name' }, cell: (r) => r.customer_name ?? r.doc_number ?? '—' },
    {
      key: 'loan_code', label: 'Préstamo', filter: { kind: 'text', param: 'loan_code' },
      cell: (r) => (r.loan_id ? <button type="button" className="font-mono text-xs text-brand-700 hover:underline" onClick={() => setViewing(r.loan_id)}>{r.loan_code ?? `#${r.loan_id}`}</button> : r.loan_code ?? '—'),
    },
    { key: 'installments', label: 'Cuotas', sort: false, cell: (r) => r.installments ?? '—' },
    { key: 'moved', label: 'Saldo movido', align: 'right', filter: { kind: 'range', min: 'moved_min', max: 'moved_max' }, cell: (r) => money(r.restructured_amount) },
    { key: 'new_amount', label: 'Nuevo total', align: 'right', filter: { kind: 'range', min: 'new_amount_min', max: 'new_amount_max' }, cell: (r) => <span className="font-medium">{money(r.new_amount)}</span> },
    { key: 'responsible', label: 'Responsable', filter: { kind: 'text', param: 'responsible' }, cell: (r) => r.responsible_name ?? '—' },
    {
      key: 'actions', label: '', action: true,
      cell: (r) => r.active && can([UI.prestamosDeuda], 'delete') && <Button variant="secondary" onClick={() => setUndoing(r)}><Undo2 size={14} /> Deshacer</Button>,
    },
  ]
  const g = useGrid<HistoryRow>({
    id: 'ploan-debt-history', queryKey: ['ploans', 'debt-history'], path: '/ploans/debt/history', columns, sort: '-date', period: 'date',
    quick: [
      { key: 'kind', label: 'Operación', filter: { kind: 'list', param: 'kind', options: ['Aplazamiento', 'Reprogramación', 'Refinanciamiento'].map((v) => ({ value: v, label: v })), all: 'Todas las operaciones' } },
      { key: 'active', label: 'Vigencia', filter: { kind: 'list', param: 'active', options: [{ value: 'true', label: 'Vigentes' }, { value: 'false', label: 'Deshechas' }], all: 'Vigentes y deshechas' } },
    ],
  })
  return (
    <>
      <Grid g={g} label="Historial de reestructuraciones" noun={['operación', 'operaciones']} placeholder="DNI, nombre o código de préstamo" rowClass={(r) => (r.active ? '' : 'text-slate-400')}
        empty="Todavía no hay reestructuraciones registradas." />
      {viewing !== null && <PLoanView id={viewing} onClose={() => setViewing(null)} />}
      {undoing && (
        <UndoDialog title={`Deshacer ${undoing.type?.toLowerCase()}`} onClose={() => setUndoing(null)}
          text={`Las cuotas anteriores del préstamo ${undoing.loan_code ?? ''} vuelven a quedar por cobrar y se quitan las nuevas (${undoing.installments}).`}
          run={(reason) => api(`/ploans/debt/${undoing.id}/undo`, { method: 'POST', body: { reason } })}
          onDone={() => { toast.success('Operación deshecha', 'El préstamo quedó como estaba antes'); qc.invalidateQueries({ queryKey: ['ploans'] }); setUndoing(null) }} />
      )}
    </>
  )
}

type Kind = 'defer' | 'reprogram' | 'refinance'
const KINDS: { key: Kind; label: string; hint: string; icon: typeof Percent }[] = [
  { key: 'defer', label: 'Aplazar cuotas', hint: 'Pasan a un mes posterior, sin interés nuevo', icon: CalendarClock },
  { key: 'reprogram', label: 'Reprogramar', hint: 'Todo el saldo en otro número de cuotas, sin interés nuevo', icon: CalendarRange },
  { key: 'refinance', label: 'Refinanciar', hint: 'Cronograma nuevo con otra tasa sobre el capital que falta', icon: Percent },
]

/** Fecha corrida `months` meses, al día de pago (o el último del mes); igual que add_months del servidor. */
function shift(iso: string, months: number, day: number): string {
  const [y, m] = iso.split('-').map(Number)
  const last = new Date(y, m - 1 + months + 1, 0)
  return isoDate(new Date(last.getFullYear(), last.getMonth(), Math.min(day, last.getDate())))
}

function Manage({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient()
  const can = useCan()
  const loan = useQuery({ queryKey: ['ploans', 'detail', id], queryFn: () => api<ApiResponse<PLoanDetail>>(`/ploans/${id}`).then((r) => r.data) })
  const d = loan.data
  const [kind, setKind] = useState<Kind>('defer')
  const [note, setNote] = useState('')
  const [picked, setPicked] = useState<number[] | null>(null)
  const [months, setMonths] = useState<number | null>(null)
  const [count, setCount] = useState('')
  const [day, setDay] = useState('')
  const [rate, setRate] = useState('')
  const [first, setFirst] = useState(() => monthOptions(1, 1)[0].value)

  const today = isoDate()
  const open = (d?.installments ?? []).filter((i) => i.active && OPEN.includes(i.status ?? '') && Number(i.amount_to_pay) > 0)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
  const chosen = picked ?? open.filter((i) => i.due_date < today).map((i) => i.id).concat(open[0] && open[0].due_date >= today ? [open[0].id] : [])
  const moving = open.filter((i) => chosen.includes(i.id))
  const payDay = (due: string) => d?.payment_day ?? Number(due.slice(8, 10))
  // Lo mínimo para que la más antigua de las elegidas deje de estar vencida
  const suggested = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((n) => !moving[0] || shift(moving[0].due_date, n, payDay(moving[0].due_date)) >= today) ?? 12
  const by = months ?? suggested

  const n = Number(count || open.length || 1)
  const dayN = Number(day || d?.payment_day || 30)
  const rateN = rate === '' ? Number(d?.interest_rate ?? 0) : Number(rate)
  const valid = Number.isInteger(n) && n >= 1 && n <= 60 && Number.isInteger(dayN) && dayN >= 1 && dayN <= 31 && rateN >= 0 && rateN <= 100
  const plan = useDebounced(JSON.stringify({ loan_id: id, kind, installment_count: n, payment_day: dayN, first_month: first, ...(kind === 'refinance' ? { interest_rate: rateN } : {}) }))
  const quote = useQuery({
    queryKey: ['ploans', 'debt-quote', plan],
    queryFn: () => api<ApiResponse<Plan>>('/ploans/debt/quote', { method: 'POST', body: JSON.parse(plan) }).then((r) => r.data),
    enabled: kind !== 'defer' && valid && open.length > 0 && JSON.parse(plan).kind === kind, retry: false,
  })
  const p = quote.data
  const current = JSON.stringify({ loan_id: id, kind, installment_count: n, payment_day: dayN, first_month: first, ...(kind === 'refinance' ? { interest_rate: rateN } : {}) }) === plan

  const save = useStamped(
    () => kind === 'defer'
      ? api('/ploans/debt/defer', { method: 'POST', body: { loan_id: id, installment_ids: moving.map((i) => i.id), months: by, note: note.trim() || null } })
      : api('/ploans/debt/restructure', { method: 'POST', body: { ...JSON.parse(plan), expected_balance: p?.balance, note: note.trim() || null } }),
    () => qc.invalidateQueries({ queryKey: ['ploans'] }), onClose)

  const allowed = can([UI.prestamosDeuda], 'add')
  const ready = allowed && !d?.deletion_pending && (kind === 'defer' ? moving.length > 0 : valid && current && !!p && !quote.isFetching)
  const th = 'px-2 py-1.5'
  const diff = p ? Number(p.new_total) - Number(p.balance) : 0

  if (d && save.showing) {
    return <RegisterProgress done={save.done} what={kind === 'defer' ? 'aplazamiento' : kind === 'reprogram' ? 'reprogramación' : 'refinanciamiento'}
      code={`Préstamo ${d.code ?? `#${id}`}`} customer={d.customer_name ?? 'Cliente no vinculado'}
      details={kind === 'defer' ? [`${moving.length} ${moving.length === 1 ? 'cuota' : 'cuotas'}`, money(moving.reduce((t, i) => t + Number(i.amount_to_pay), 0))]
        : [`${n} ${n === 1 ? 'cuota' : 'cuotas'}`, money(p?.new_total)]}
      saving="Actualizando el cronograma" opening="Cronograma actualizado" />
  }
  return (
    <Modal wide open title={d ? `Gestionar deuda · préstamo ${d.code ?? `#${d.id}`}` : 'Gestionar deuda'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        {allowed && <Button disabled={!ready} onClick={save.run}>{KINDS.find((k) => k.key === kind)?.label}</Button>}</>}>
      <ErrorBox error={loan.error ?? save.error} />
      {!d ? <p className="text-sm text-slate-500">Cargando…</p> : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <div><div className="text-base font-semibold">{d.customer_name ?? 'Cliente no vinculado'}</div>
              <div className="text-xs text-slate-500">DNI {d.doc_number ?? '—'} · {d.agreement ?? 'Sin convenio'} · interés {Number(d.interest_rate)}%</div></div>
            <div className="text-right"><div className="text-xs text-slate-500">Saldo por cobrar</div><div className="text-lg font-semibold tabular-nums">{money(d.pending_amount)}</div></div>
          </div>
          {d.deletion_pending && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">Hay una solicitud para eliminar este préstamo: no se puede reestructurar hasta que se decida.</p>}
          {!allowed && <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-600">Tu rol puede ver la deuda, pero no reestructurarla.</p>}
          <div role="radiogroup" aria-label="Operación" className="grid gap-2 sm:grid-cols-3">
            {KINDS.map(({ key, label, hint, icon: Icon }) => (
              <button key={key} type="button" role="radio" aria-checked={kind === key} onClick={() => { setKind(key); save.reset() }}
                className={`rounded-lg border p-3 text-left ${kind === key ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                <span className="flex items-center gap-2 font-medium"><Icon size={16} className="shrink-0 text-brand-600" /> {label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>
              </button>
            ))}
          </div>

          {kind === 'defer' ? (
            <>
              <Field label="Pasar cada cuota" className="max-w-xs">
                <Select value={by} onChange={(e) => setMonths(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, k) => <option key={k} value={k + 1}>{k === 0 ? 'Al mes siguiente' : `${k + 1} meses después`}</option>)}
                </Select>
              </Field>
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-sm">
                  <thead className={HEAD}><tr><th className="w-8 px-2" /><th className={th}>Cuota</th><th className={th}>Vence</th><th className={th}>Pasa al</th><th className={`${th} text-right`}>Saldo</th></tr></thead>
                  <tbody>{open.map((i) => {
                    const on = chosen.includes(i.id)
                    return (
                      <tr key={i.id} className="cursor-pointer border-t border-slate-100" onClick={() => setPicked(on ? chosen.filter((x) => x !== i.id) : [...chosen, i.id])}>
                        <td className="px-2 text-center"><input type="checkbox" className="accent-brand-600" checked={on} readOnly aria-label={`Aplazar la cuota ${i.num}`} /></td>
                        <td className={th}>{i.num}</td>
                        <td className={`${th} whitespace-nowrap ${i.due_date < today ? 'text-red-700' : ''}`}>{fmtDate(i.due_date)}</td>
                        <td className={`${th} whitespace-nowrap font-medium`}>{on ? fmtDate(shift(i.due_date, by, payDay(i.due_date))) : '—'}</td>
                        <td className={`${th} text-right whitespace-nowrap tabular-nums`}>{money(i.amount_to_pay)}</td>
                      </tr>
                    )
                  })}</tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="Número de cuotas"><Input type="number" min={1} max={60} value={count} placeholder={String(open.length || 1)} onChange={(e) => setCount(e.target.value)} /></Field>
                <Field label="Primera cuota"><Select value={first} onChange={(e) => setFirst(e.target.value)}>
                  {monthOptions(0, 12).map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</Select></Field>
                <Field label="Día de pago"><Input type="number" min={1} max={31} value={day} placeholder={String(d.payment_day ?? 30)} onChange={(e) => setDay(e.target.value)} /></Field>
                {kind === 'refinance' && <Field label="Interés nuevo (%)"><Input type="number" min={0} max={100} step="0.01" value={rate} placeholder={String(Number(d.interest_rate))} onChange={(e) => setRate(e.target.value)} /></Field>}
              </div>
              {!valid && <p className="text-red-700">Revisa los datos: de 1 a 60 cuotas, día de pago de 1 a 31 e interés de 0 a 100 %.</p>}
              <ErrorBox error={quote.error} />
              {p && valid && (
                <div className={current ? '' : 'opacity-60'}>
                  <p className="mb-2">
                    {kind === 'refinance' ? <>Capital que falta {money(p.capital)} + interés {money(p.interest)} = <b>{money(p.new_total)}</b>. </> : <>Se reparten <b>{money(p.new_total)}</b>. </>}
                    {kind === 'refinance' && <span className={diff > 0.05 ? 'text-amber-700' : 'text-slate-500'}>
                      {Math.abs(diff) <= 0.05 ? 'La deuda queda igual.' : `La deuda ${diff > 0 ? 'sube' : 'baja'} ${money(Math.abs(diff))}.`} </span>}
                    <span className="text-slate-500">Reemplaza {p.replaced.length === 1 ? `la cuota ${p.replaced[0]}` : `${p.replaced.length} cuotas por cobrar`}.</span>
                  </p>
                  <div className="max-h-72 overflow-auto rounded-md border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className={HEAD}><tr><th className={th}>Nº</th><th className={th}>Vence</th><th className={`${th} text-right`}>Capital</th><th className={`${th} text-right`}>Interés</th><th className={`${th} text-right`}>Cuota</th></tr></thead>
                      <tbody>{p.rows.map((r) => (
                        <tr key={r.num} className="border-t border-slate-100"><td className={th}>{r.num}</td><td className={`${th} whitespace-nowrap`}>{fmtDate(r.due_date)}</td>
                          <td className={`${th} text-right tabular-nums`}>{money(r.capital)}</td><td className={`${th} text-right tabular-nums`}>{money(r.interest)}</td>
                          <td className={`${th} text-right font-medium tabular-nums`}>{money(r.total)}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
          {allowed && <Field label="Nota (opcional)"><Input value={note} maxLength={500} placeholder="Ej.: no se le descontó en planilla" onChange={(e) => setNote(e.target.value)} /></Field>}
        </div>
      )}
    </Modal>
  )
}
