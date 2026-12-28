import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, FileText, MessageSquareWarning, Send } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import RegisterProgress from '../components/RegisterProgress'
import { Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Select, SkeletonRows } from '../components/ui'
import { api } from '../lib/api'
import { useStores } from '../lib/catalog'
import {
  monthBounds, monthName, monthRange, PAY_METHODS, PERIOD_STATUS,
  type ExpensePeriod, type PayMethod, type PeriodList, type PeriodStatus,
} from '../lib/expenses'
import { fmtDate, fmtDateTime, money } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { useStamped } from '../lib/registerProgress'

/*
 * Gastos › Rendiciones: a fin de mes cada sede envía sus gastos al gerente (quien tiene acceso a Administración).
 * Al enviarla, los gastos de ese mes quedan bloqueados. El gerente la observa (vuelve a abrirse para corregir)
 * o registra el reembolso, y el mes queda cerrado.
 */

const thisYear = new Date().getFullYear()

export default function ExpensePeriods() {
  const can = useCan()
  const qc = useQueryClient()
  const [sp, setSp] = useSearchParams()
  const stores = useStores()
  const year = Number(sp.get('anio') ?? thisYear)
  const store = sp.get('tienda') ?? ''
  const st = (sp.get('estado') ?? '') as PeriodStatus | ''
  const [sending, setSending] = useState<ExpensePeriod | null>(null)
  const [observing, setObserving] = useState<ExpensePeriod | null>(null)
  const [paying, setPaying] = useState<ExpensePeriod | null>(null)
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    if (v) n.set(k, v)
    else n.delete(k)
    setSp(n, { replace: true })
  }

  const params = { year, store_id: store, status: st }
  const list = useQuery({
    queryKey: ['expense-periods', params],
    queryFn: () => api<PeriodList>('/expense-periods', { query: params }),
    placeholderData: (prev) => prev,
  })
  const rows = list.data?.data ?? []
  const manager = !!list.data?.is_manager
  const pending = rows.filter((r) => r.status === 'ENVIADA')
  const canSend = can([UI.gastos], 'add')
  const done = () => {
    qc.invalidateQueries({ queryKey: ['expense-periods'] })
    qc.invalidateQueries({ queryKey: ['expenses'] })
    qc.invalidateQueries({ queryKey: ['expense-report'] })
    qc.invalidateQueries({ queryKey: ['petty-cash'] })
  }

  return (
    <>
      <PageHeader title="Rendiciones de gastos"
        subtitle="A fin de mes, cada sede envía sus gastos al gerente. Al enviarla, los gastos del mes quedan bloqueados; el gerente la observa o registra el reembolso y cierra el mes. Lo pagado con caja chica no se rinde aquí." />

      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <Field label="Año" className="sm:w-32">
          <Select value={year} onChange={(e) => set('anio', e.target.value === String(thisYear) ? '' : e.target.value)}>
            {[thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </Field>
        {(stores.data?.length ?? 0) > 1 && (
          <Field label="Sede" className="sm:w-56">
            <Select value={store} onChange={(e) => set('tienda', e.target.value)}>
              <option value="">Todas las sedes</option>
              {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Estado" className="sm:w-56">
          <Select value={st} onChange={(e) => set('estado', e.target.value)}>
            <option value="">Todos</option>
            {(Object.keys(PERIOD_STATUS) as PeriodStatus[]).map((k) => <option key={k} value={k}>{PERIOD_STATUS[k].label}</option>)}
          </Select>
        </Field>
      </div>

      <ErrorBox error={list.error} />
      {manager && pending.length > 0 && !st && (
        <button type="button" onClick={() => set('estado', 'ENVIADA')}
          className="mb-3 flex w-full items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <Send size={16} className="shrink-0" />
          <span><b>{pending.length} {pending.length === 1 ? 'rendición espera' : 'rendiciones esperan'}</b> tu revisión
            ({money(pending.reduce((s, r) => s + Number(r.sent_amount ?? r.amount), 0))}). Toca para verlas.</span>
        </button>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Mes</th><th className="px-3 py-2">Sede</th><th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Estado</th><th className="px-3 py-2">Detalle</th><th className="px-3 py-2 text-right" />
            </tr>
          </thead>
          <tbody>
            {list.isPending ? <SkeletonRows cols={6} /> : rows.length === 0 ? (
              <EmptyRow cols={6}>{st ? 'No hay rendiciones con ese estado.' : `No hay gastos por reembolsar en ${year}.`}</EmptyRow>
            ) : rows.map((r) => {
              const b = monthBounds(r.year, r.month)
              const isCurrent = `${r.year}-${String(r.month).padStart(2, '0')}` === monthRange().to.slice(0, 7)
              const open = r.status === 'ABIERTA' || r.status === 'OBSERVADA'
              return (
                <tr key={`${r.store_id}-${r.month}`} className="border-t border-slate-100 align-top">
                  <td className="px-3 py-2 font-medium capitalize whitespace-nowrap">{monthName(r.year, r.month)}{isCurrent && <span className="ml-1.5 text-[0.6875rem] font-normal text-slate-500 normal-case">(en curso)</span>}</td>
                  <td className="px-3 py-2">{r.store_name}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                    <div className="font-semibold">{money(r.status === 'ENVIADA' || r.status === 'CERRADA' ? r.sent_amount : r.amount)}</div>
                    <div className="text-[0.6875rem] text-slate-500">{r.count} {r.count === 1 ? 'gasto' : 'gastos'}</div>
                  </td>
                  <td className="px-3 py-2"><span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${PERIOD_STATUS[r.status].cls}`}>{PERIOD_STATUS[r.status].label}</span></td>
                  <td className="px-3 py-2 text-xs text-slate-600">
                    {r.status === 'CERRADA' && <>
                      Reembolsado <b className="text-slate-800">{money(r.reimbursed_amount)}</b> el {fmtDate(r.reimbursed_date ?? '')}
                      {' '}({PAY_METHODS.find(([v]) => v === r.reimbursed_method)?.[1] ?? r.reimbursed_method}{r.reimbursed_ref ? ` · ${r.reimbursed_ref}` : ''})
                      <div>por {r.closed_by}</div>
                    </>}
                    {r.status === 'OBSERVADA' && <><span className="text-rose-700 dark:text-rose-300">«{r.observation}»</span><div>{r.observed_by} · {fmtDateTime(r.observed_time)}</div></>}
                    {r.status === 'ENVIADA' && <>Enviada por {r.sent_by} · {fmtDateTime(r.sent_time)}{r.note && <div>«{r.note}»</div>}</>}
                    {r.status === 'ABIERTA' && <>Se pueden registrar y corregir gastos.</>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Link to={`/gastos/reporte?desde=${b.from}&hasta=${b.to}&tienda=${r.store_id}&rendicion=1&forma=REEMBOLSO`}>
                        <Button variant="secondary" className="!h-8 !px-2.5 !text-xs"><FileText size={14} /> Reporte</Button>
                      </Link>
                      {open && canSend && r.count > 0 && (
                        <Button className="!h-8 !px-2.5 !text-xs" onClick={() => setSending(r)}><Send size={14} /> {r.status === 'OBSERVADA' ? 'Reenviar' : 'Enviar al gerente'}</Button>
                      )}
                      {r.status === 'ENVIADA' && manager && <>
                        <Button variant="secondary" className="!h-8 !px-2.5 !text-xs" onClick={() => setObserving(r)}><MessageSquareWarning size={14} /> Observar</Button>
                        <Button className="!h-8 !px-2.5 !text-xs" onClick={() => setPaying(r)}><CheckCircle2 size={14} /> Reembolsar</Button>
                      </>}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {sending && <SendDialog period={sending} onClose={() => setSending(null)} onDone={done} />}
      {observing && <ObserveDialog period={observing} onClose={() => setObserving(null)} onDone={done} />}
      {paying && <ReimburseDialog period={paying} onClose={() => setPaying(null)} onDone={done} />}
    </>
  )
}

const textArea = 'min-h-20 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm'

function Head({ p }: { p: ExpensePeriod }) {
  return <p className="mb-3 text-sm"><b className="capitalize">{monthName(p.year, p.month)}</b> · {p.store_name} · {p.count} {p.count === 1 ? 'gasto' : 'gastos'}</p>
}

function Progress({ p, amount, ...props }: { p: ExpensePeriod; amount: string | null } & Pick<ComponentProps<typeof RegisterProgress>, 'done' | 'what' | 'saving' | 'opening'>) {
  const month = monthName(p.year, p.month)
  return <RegisterProgress {...props} customer={month[0].toUpperCase() + month.slice(1)}
    details={[p.store_name, `${p.count} ${p.count === 1 ? 'gasto' : 'gastos'}`, money(amount)]} />
}

function SendDialog({ period: p, onClose, onDone }: { period: ExpensePeriod; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('')
  const isCurrent = `${p.year}-${String(p.month).padStart(2, '0')}` === monthRange().to.slice(0, 7)
  const send = useStamped(() => api('/expense-periods/send', { method: 'POST', body: { store_id: p.store_id, year: p.year, month: p.month, note: note.trim() || null } }), onDone, onClose)
  if (send.showing) {
    return <Progress p={p} amount={p.amount} done={send.done} what="rendición"
      saving="Avisando al gerente y bloqueando los gastos del mes" opening="Volviendo a Rendiciones…" />
  }
  return (
    <Modal open title={p.status === 'OBSERVADA' ? 'Reenviar rendición' : 'Enviar rendición al gerente'} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button onClick={send.run}><Send size={15} /> Enviar {money(p.amount)}</Button>
      </>}>
      <ErrorBox error={send.error} />
      <Head p={p} />
      <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-500/10">Total a rendir: <b className="tabular-nums">{money(p.amount)}</b></div>
      {p.status === 'OBSERVADA' && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">Observación del gerente: «{p.observation}»</p>}
      <p className="mb-3 text-sm text-slate-600">
        Al enviarla, los gastos de este mes ya no se podrán registrar, editar ni anular, salvo que el gerente la observe.
        {isCurrent && <b className="text-amber-700 dark:text-amber-300"> El mes todavía no termina: los gastos que surjan después tendrán que ir al mes siguiente.</b>}
      </p>
      <Field label="Nota para el gerente"><textarea className={textArea} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></Field>
    </Modal>
  )
}

function ObserveDialog({ period: p, onClose, onDone }: { period: ExpensePeriod; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState('')
  const obs = useStamped(() => api(`/expense-periods/${p.id}/observe`, { method: 'POST', body: { observation: text.trim() } }), onDone, onClose)
  if (obs.showing) {
    return <Progress p={p} amount={p.sent_amount ?? p.amount} done={obs.done} what="observación"
      saving="Avisando a la sede y reabriendo sus gastos" opening={`Se avisó a ${p.sent_by ?? 'quien la envió'}`} />
  }
  return (
    <Modal open title="Observar rendición" onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button disabled={text.trim().length < 3} onClick={obs.run}>Devolver con observación</Button>
      </>}>
      <ErrorBox error={obs.error} />
      <Head p={p} />
      <p className="mb-3 text-sm text-slate-600">La rendición vuelve a la sede para que corrija los gastos y la reenvíe.</p>
      <Field label="Observación *"><textarea className={textArea} value={text} maxLength={500} autoFocus onChange={(e) => setText(e.target.value)} placeholder="Ej.: falta el comprobante del gasto del día 12" /></Field>
    </Modal>
  )
}

function ReimburseDialog({ period: p, onClose, onDone }: { period: ExpensePeriod; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ amount: p.sent_amount ?? p.amount, date: monthRange().to, method: 'EFECTIVO' as PayMethod, reference: '', note: '' })
  const upd = (x: Partial<typeof f>) => setF((s) => ({ ...s, ...x }))
  const pay = useStamped(() => api(`/expense-periods/${p.id}/reimburse`, {
    method: 'POST', body: { ...f, reference: f.reference.trim() || null, note: f.note.trim() || null },
  }), onDone, onClose)
  if (pay.showing) {
    return <Progress p={p} amount={f.amount} done={pay.done} what="reembolso"
      saving="Registrando el reembolso y cerrando el mes" opening="El mes quedó cerrado · volviendo a Rendiciones…" />
  }
  const diff = Number(f.amount) - Number(p.sent_amount ?? p.amount)
  return (
    <Modal open title="Reembolsar y cerrar el mes" onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button disabled={!(Number(f.amount) > 0) || !f.date} onClick={pay.run}>
          <CheckCircle2 size={15} /> Registrar reembolso
        </Button>
      </>}>
      <ErrorBox error={pay.error} />
      <Head p={p} />
      <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-500/10">
        Rendido: <b className="tabular-nums">{money(p.sent_amount)}</b> · enviado por {p.sent_by} el {fmtDateTime(p.sent_time)}
        {p.note && <div className="text-slate-600">«{p.note}»</div>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Monto reembolsado (S/) *"><Input type="number" inputMode="decimal" step="0.01" min="0.01" value={f.amount} onChange={(e) => upd({ amount: e.target.value })} className="tabular-nums" /></Field>
        <Field label="Fecha *"><Input type="date" value={f.date} max={monthRange().to} onChange={(e) => upd({ date: e.target.value })} /></Field>
        <Field label="Forma">
          <Select value={f.method} onChange={(e) => upd({ method: e.target.value as PayMethod })}>
            {PAY_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Referencia"><Input value={f.reference} maxLength={64} onChange={(e) => upd({ reference: e.target.value })} placeholder="N.º de operación (opcional)" /></Field>
        <Field label="Nota" className="sm:col-span-2"><Input value={f.note} maxLength={500} onChange={(e) => upd({ note: e.target.value })} placeholder="Opcional" /></Field>
      </div>
      {Math.abs(diff) >= 0.005 && <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">El monto es {money(Math.abs(diff))} {diff > 0 ? 'mayor' : 'menor'} que lo rendido.</p>}
      <p className="mt-3 text-xs text-slate-500">Al registrar el reembolso, el mes queda cerrado para esta sede.</p>
    </Modal>
  )
}
