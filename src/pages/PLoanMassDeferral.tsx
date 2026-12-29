import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Search, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import RegisterProgress from '../components/RegisterProgress'
import { Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Pager, Select, SkeletonRows } from '../components/ui'
import { api } from '../lib/api'
import { useAgreements, usePaymentMethods } from '../lib/catalog'
import { fmtDate, fmtDateTime, money, monthOptions } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { useStamped } from '../lib/registerProgress'
import { toast } from '../lib/toast'
import type { ApiList, ApiResponse } from '../lib/types'

const PAGE_SIZE = 100
const HEAD = 'border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase'

interface DueRow {
  id: number; loan_id: number; loan_code: string | null; num: number; due_date: string; payment_day: number; amount: string
  paid_amount: string; doc_number: string | null; customer_name: string | null; agreement: string | null; paymentmethod: string | null
}
interface Batch { batch: string; record_date: string | null; responsible_name: string | null; loans: number; active_loans: number; amount: string }

/** Préstamos › Aplazamiento masivo: pasa al mes siguiente las cuotas que no se cobraron, todas juntas. */
export default function PLoanMassDeferral() {
  const qc = useQueryClient()
  const can = useCan()
  const agreements = useAgreements()
  const methods = usePaymentMethods()
  const [until, setUntil] = useState(() => monthOptions(0, 0)[0].value)
  const [target, setTarget] = useState(() => monthOptions(1, 1)[0].value)
  const [agreementId, setAgreementId] = useState('')
  const [methodId, setMethodId] = useState('')
  const [search, setSearch] = useState('')
  const [skipped, setSkipped] = useState<Set<number>>(new Set()) // cuotas que NO se aplazan
  const [page, setPage] = useState(1)
  const [confirming, setConfirming] = useState(false)
  const [note, setNote] = useState('')

  const [year, month] = until.split('-').map(Number)
  const list = useQuery({
    queryKey: ['ploans', 'debt-due', { year, month, agreementId, methodId }],
    queryFn: () => api<ApiList<DueRow>>('/ploans/debt/due', { query: { year, month, agreement_id: agreementId, paymentmethod_id: methodId } }).then((r) => r.data),
  })
  const rows = useMemo(() => list.data ?? [], [list.data])
  const shown = useMemo(() => {
    const t = search.trim().toLowerCase()
    return t ? rows.filter((r) => `${r.customer_name} ${r.doc_number} ${r.loan_code}`.toLowerCase().includes(t)) : rows
  }, [rows, search])
  // El buscador solo filtra lo que se ve: se aplaza todo lo marcado de la lista, aunque no esté a la vista
  const chosen = rows.filter((r) => !skipped.has(r.id))
  const total = chosen.reduce((t, r) => t + Number(r.amount), 0)
  const loans = new Set(chosen.map((r) => r.loan_id)).size
  const allShown = shown.length > 0 && shown.every((r) => !skipped.has(r.id))
  const toggle = (ids: number[], on: boolean) => setSkipped((s) => {
    const next = new Set(s)
    for (const id of ids) if (on) next.delete(id); else next.add(id)
    return next
  })
  const refilter = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setSkipped(new Set()); setPage(1) }
  const label = (iso: string) => monthOptions(-3, 13).find((m) => m.value === iso)?.label.toLowerCase() ?? ''
  const targets = monthOptions(0, 12).filter((m) => m.value > until)

  const save = useStamped(
    () => api('/ploans/debt/mass-defer', { method: 'POST', body: { installment_ids: chosen.map((r) => r.id), target, note: note.trim() || null } }),
    () => { setConfirming(false); setNote(''); setSkipped(new Set()); qc.invalidateQueries({ queryKey: ['ploans'] }) })
  const allowed = can([UI.prestamosAplazamiento], 'add')
  // Lo que se muestra durante la animación: al terminar la lista ya cambió
  const [sent, setSent] = useState({ count: 0, loans: 0, total: 0 })

  return (
    <>
      <PageHeader title="Aplazamiento masivo de cuotas" subtitle="Pasa a otro mes, todas juntas, las cuotas de préstamos que no se cobraron. No agrega interés." />
      <div className="mb-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-surface p-3 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Cuotas sin cobrar hasta">
          <Select value={until} onChange={(e) => { const v = e.target.value; refilter(setUntil)(v); if (target <= v) setTarget(monthOptions(0, 13).find((m) => m.value > v)!.value) }}>
            {monthOptions(-3, 2).map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Select>
        </Field>
        <Field label="Pasan a">
          <Select value={target} onChange={(e) => setTarget(e.target.value)}>{targets.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</Select>
        </Field>
        <Field label="Convenio">
          <Select value={agreementId} onChange={(e) => refilter(setAgreementId)(e.target.value)}>
            <option value="">Todos</option>{agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname}</option>)}
          </Select>
        </Field>
        <Field label="Forma de pago">
          <Select value={methodId} onChange={(e) => refilter(setMethodId)(e.target.value)}>
            <option value="">Todas</option>{methods.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname ?? a.name}</option>)}
          </Select>
        </Field>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 max-sm:basis-full sm:max-w-md">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="Buscar en la lista: nombre, DNI o préstamo…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
        </div>
        <span className="text-sm text-slate-600"><b className="text-slate-900 tabular-nums">{chosen.length}</b> de {rows.length} {rows.length === 1 ? 'cuota' : 'cuotas'} · {loans} {loans === 1 ? 'préstamo' : 'préstamos'} · <b className="text-slate-900 tabular-nums">{money(total)}</b></span>
        {allowed && <Button className="ml-auto max-sm:w-full" disabled={!chosen.length || list.isFetching} onClick={() => { save.reset(); setConfirming(true) }}><CalendarClock size={16} /> Aplazar {chosen.length || ''}</Button>}
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="w-full text-sm">
          <thead className={HEAD}>
            <tr><th className="w-10 px-3"><input type="checkbox" className="accent-brand-600" checked={allShown} disabled={!shown.length} onChange={(e) => toggle(shown.map((r) => r.id), e.target.checked)} aria-label="Marcar todas" /></th>
              <th className="px-2 py-2">Cliente</th><th className="px-2 py-2 max-sm:hidden">Convenio</th><th className="px-2 py-2 max-sm:hidden">Forma de pago</th><th className="px-2 py-2 max-sm:hidden">Préstamo · cuota</th>
              <th className="px-2 py-2">Vence</th><th className="px-3 py-2 text-right">Saldo</th></tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => {
              const on = !skipped.has(r.id)
              return (
                <tr key={r.id} className={`cursor-pointer border-t border-slate-100 hover:bg-slate-50 ${on ? '' : 'text-slate-400'}`} onClick={() => toggle([r.id], !on)}>
                  <td className="px-3 text-center"><input type="checkbox" className="accent-brand-600" checked={on} readOnly aria-label={`Aplazar la cuota ${r.num} de ${r.customer_name ?? r.doc_number}`} /></td>
                  <td className="px-2 py-2">{r.customer_name ?? 'Cliente no vinculado'}<div className="font-mono text-xs text-slate-500">{r.doc_number}<span className="sm:hidden"> · {r.loan_code} · cuota {r.num}</span></div></td>
                  <td className="px-2 py-2 text-xs max-sm:hidden">{r.agreement ?? '—'}</td><td className="px-2 py-2 text-xs max-sm:hidden">{r.paymentmethod ?? '—'}</td>
                  <td className="px-2 py-2 font-mono text-xs max-sm:hidden">{r.loan_code ?? `#${r.loan_id}`} · {r.num}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{fmtDate(r.due_date)}</td>
                  <td className="px-3 py-2 text-right font-medium whitespace-nowrap tabular-nums">{money(r.amount)}{Number(r.paid_amount) > 0 && <div className="text-xs font-normal text-slate-500">pagó {money(r.paid_amount)}</div>}</td>
                </tr>
              )
            })}
            {list.data && shown.length === 0 && <EmptyRow cols={7}>{rows.length ? 'Nada coincide con la búsqueda.' : 'No hay cuotas sin cobrar para esos filtros.'}</EmptyRow>}
            {list.isPending && <SkeletonRows cols={7} />}
          </tbody>
        </table>
        <Pager page={page} total={shown.length} pageSize={PAGE_SIZE} onPage={setPage} noun={['cuota', 'cuotas']} />
      </div>
      <Batches />

      {save.showing ? (
        <RegisterProgress done={save.done} what="aplazamiento" customer={`${sent.count} ${sent.count === 1 ? 'cuota' : 'cuotas'} de ${sent.loans} ${sent.loans === 1 ? 'préstamo' : 'préstamos'}`}
          details={[money(sent.total), `Pasan a ${label(target)}`]} saving="Creando las cuotas nuevas" opening="Cronogramas actualizados" />
      ) : confirming && (
        <Modal open title="Aplazar cuotas" onClose={() => setConfirming(false)} footer={<>
          <Button variant="secondary" onClick={() => setConfirming(false)}>Volver</Button>
          <Button disabled={!chosen.length} onClick={() => { setSent({ count: chosen.length, loans, total }); save.run() }}>Aplazar {chosen.length} {chosen.length === 1 ? 'cuota' : 'cuotas'}</Button></>}>
          <div className="space-y-3 text-sm">
            <ErrorBox error={save.error} />
            <p><b>{chosen.length}</b> {chosen.length === 1 ? 'cuota' : 'cuotas'} de <b>{loans}</b> {loans === 1 ? 'préstamo' : 'préstamos'}, por <b>{money(total)}</b>, {chosen.length === 1 ? 'pasa' : 'pasan'} a <b>{label(target)}</b>, al día de pago de cada préstamo.</p>
            <p className="text-slate-600">Si ya se cobraron cuotas de este mes, regístralas primero en Procesar pagos. Lo que apliques aquí se puede deshacer mientras no se cobren las cuotas nuevas.</p>
            <Field label="Nota (opcional)"><Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
        </Modal>
      )}
    </>
  )
}

function Batches() {
  const qc = useQueryClient()
  const can = useCan()
  const [undoing, setUndoing] = useState<Batch | null>(null)
  const list = useQuery({
    queryKey: ['ploans', 'debt-batches'],
    queryFn: () => api<{ batches: Batch[] }>('/ploans/debt/history', { query: { mass: true, take: 10 } }).then((r) => r.batches),
  })
  if (!list.data?.length) return <ErrorBox error={list.error} />
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-sm font-semibold">Últimos aplazamientos masivos</h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-surface text-sm shadow-card">
        {list.data.map((b) => (
          <li key={b.batch} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
            <span className="whitespace-nowrap">{fmtDateTime(b.record_date)}</span>
            <span>{b.loans} {b.loans === 1 ? 'préstamo' : 'préstamos'} · <b className="tabular-nums">{money(b.amount)}</b></span>
            <span className="text-slate-500">{b.responsible_name}</span>
            <span className="ml-auto text-slate-500">{b.active_loans === 0 ? 'Deshecho' : b.active_loans < b.loans ? `${b.loans - b.active_loans} deshechos` : ''}</span>
            {b.active_loans > 0 && can([UI.prestamosAplazamiento], 'delete') && <Button variant="secondary" onClick={() => setUndoing(b)}><Undo2 size={14} /> Deshacer</Button>}
          </li>
        ))}
      </ul>
      {undoing && (
        <UndoDialog title="Deshacer aplazamiento masivo" onClose={() => setUndoing(null)}
          text={`Las cuotas de ${undoing.active_loans} ${undoing.active_loans === 1 ? 'préstamo vuelve' : 'préstamos vuelven'} a su fecha anterior. Los préstamos cuyas cuotas nuevas ya tengan cobros se quedan como están.`}
          run={(reason) => api<ApiResponse<{ undone: number; failed: string[] }>>('/ploans/debt/mass-undo', { method: 'POST', body: { batch: undoing.batch, reason } }).then((r) => r.data)}
          onDone={(r) => {
            const { undone, failed } = r as { undone: number; failed: string[] }
            if (undone) toast.success(`${undone} ${undone === 1 ? 'préstamo restaurado' : 'préstamos restaurados'}`)
            if (failed.length) toast.error(`${failed.length} sin deshacer`, failed.slice(0, 3).join(' · ') + (failed.length > 3 ? '…' : ''))
            qc.invalidateQueries({ queryKey: ['ploans'] }); setUndoing(null)
          }} />
      )}
    </section>
  )
}

export function UndoDialog({ title, text, run, onDone, onClose }: {
  title: string; text: string; run: (reason: string) => Promise<unknown>; onDone: (r: unknown) => void; onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const m = useMutation({ mutationFn: () => run(reason.trim()), onSuccess: onDone })
  return (
    <Modal open title={title} onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Volver</Button>
      <Button variant="danger" disabled={reason.trim().length < 3 || m.isPending} onClick={() => m.mutate()}><Undo2 size={15} /> Deshacer</Button></>}>
      <div className="space-y-3 text-sm">
        <ErrorBox error={m.error} />
        <p>{text}</p>
        <Field label="Motivo"><Input autoFocus value={reason} maxLength={300} placeholder="Ej.: se eligió el mes equivocado" onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Modal>
  )
}
