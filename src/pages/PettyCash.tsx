import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2, ClipboardCheck, Coins, HandCoins, MessageSquareWarning, Plus, Scale, Send, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CountDialog, CountHistory, LastCount, ResolveDialog } from '../components/CashCount'
import RegisterProgress from '../components/RegisterProgress'
import { Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Select, SkeletonRows } from '../components/ui'
import { api } from '../lib/api'
import {
  isLow, monthRange, MOVE_TYPES, PAY_METHODS, useExpensesChanged, usePettyCash, voucherText,
  type KardexRow, type PayMethod, type PettyBox, type PettyMove, type PettyMoveDetail,
} from '../lib/expenses'
import { fmtDate, fmtDateTime, money } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { useStamped } from '../lib/registerProgress'
import type { ApiList, ApiResponse } from '../lib/types'

/*
 * Gastos › Caja chica: cómo trabaja cada sede. Con reembolso rinde el mes (Rendiciones); con caja chica gasta de un
 * fondo que entrega el gerente y pide que se lo repongan. Solo el gerente abre, cambia, repone y cierra la caja.
 */

type Dialog = { kind: 'open' | 'fund' | 'close' | 'request' | 'review' | 'count' | 'resolve'; box: PettyBox }

export default function PettyCash() {
  const [sp, setSp] = useSearchParams()
  const q = usePettyCash()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const boxes = q.data?.data ?? []
  const manager = !!q.data?.is_manager
  const chosen = sp.get('sede')
  const box = boxes.length === 1 ? boxes[0] : boxes.find((b) => String(b.store_id) === chosen)
  const show = (id: string) => setSp(id ? { sede: id } : {}, { replace: false })
  const waiting = boxes.filter((b) => b.pending)
  const uneven = boxes.filter((b) => b.count?.status === 'PENDIENTE')

  return (
    <>
      <PageHeader title="Caja chica"
        subtitle="Cada sede trabaja con reembolso (rinde sus gastos del mes) o con caja chica (gasta de un fondo que se repone). El gerente elige la forma." />
      <ErrorBox error={q.error} />
      {box ? (
        <>
          {boxes.length > 1 && <Button variant="secondary" className="mb-3" onClick={() => show('')}><ArrowLeft size={15} /> Todas las sedes</Button>}
          <BoxDetail box={box} manager={manager} onAction={(kind) => setDialog({ kind, box })} />
        </>
      ) : (
        <>
          {manager && waiting.length > 0 && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <Send size={16} className="shrink-0" />
              <span><b>{waiting.length} {waiting.length === 1 ? 'sede espera' : 'sedes esperan'}</b> su reposición ({money(waiting.reduce((s, b) => s + Number(b.pending!.amount), 0))}).</span>
            </div>
          )}
          {manager && uneven.length > 0 && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <Scale size={16} className="shrink-0" />
              <span><b>{uneven.length} {uneven.length === 1 ? 'arqueo con diferencia espera' : 'arqueos con diferencia esperan'}</b> tu decisión.</span>
            </div>
          )}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
            <table className="rtable w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Sede</th><th className="px-3 py-2">Forma de trabajo</th><th className="px-3 py-2 text-right">Fondo</th>
                  <th className="px-3 py-2 text-right">Saldo</th><th className="px-3 py-2 text-right">Por reponer</th><th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {q.isPending ? <SkeletonRows cols={6} /> : boxes.length === 0 ? <EmptyRow cols={6}>No tienes sedes asignadas.</EmptyRow> : boxes.map((b) => {
                  const cash = b.mode === 'CAJA'
                  return (
                    <tr key={b.store_id} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-medium">{b.store_name}</td>
                      <td className="px-3 py-2"><ModeTag mode={b.mode} /></td>
                      <td className="px-3 py-2 text-right tabular-nums">{cash ? money(b.fund) : '—'}</td>
                      <td className={`px-3 py-2 text-right font-semibold tabular-nums ${isLow(b) ? 'text-rose-700 dark:text-rose-300' : ''}`}>{cash ? money(b.balance) : '—'}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{!cash ? '—' : b.pending ? <span className="text-amber-700 dark:text-amber-300">{money(b.pending.amount)} pedido</span> : money(b.to_replenish)}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {cash && <Button variant="secondary" className="!h-8 !px-2.5 !text-xs" onClick={() => show(String(b.store_id))}>Ver caja</Button>}
                          {cash && manager && b.pending && <Button className="!h-8 !px-2.5 !text-xs" onClick={() => setDialog({ kind: 'review', box: b })}><HandCoins size={14} /> Revisar</Button>}
                          {cash && manager && b.count?.status === 'PENDIENTE' && <Button className="!h-8 !px-2.5 !text-xs" onClick={() => setDialog({ kind: 'resolve', box: b })}><Scale size={14} /> Ver diferencia</Button>}
                          {!cash && manager && <Button variant="secondary" className="!h-8 !px-2.5 !text-xs" onClick={() => setDialog({ kind: 'open', box: b })}><Coins size={14} /> Pasar a caja chica</Button>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {dialog?.kind === 'request' && <RequestDialog box={dialog.box} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'count' && <CountDialog box={dialog.box} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'resolve' && dialog.box.count && <ResolveDialog box={dialog.box} count={dialog.box.count} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'review' && dialog.box.pending && <ReviewDialog move={dialog.box.pending} onClose={() => setDialog(null)} />}
      {(dialog?.kind === 'open' || dialog?.kind === 'fund' || dialog?.kind === 'close') && (
        <MoneyDialog key={dialog.kind} kind={dialog.kind} box={dialog.box} onClose={() => setDialog(null)} />
      )}
    </>
  )
}

/** «EFECTIVO · OP 9» → «Efectivo · OP 9» */
const methodText = (d: string) => d.split(' · ').map((x, i) => (i === 0 ? PAY_METHODS.find(([v]) => v === x)?.[1] ?? x : x)).join(' · ')

function ModeTag({ mode }: { mode: PettyBox['mode'] }) {
  return mode === 'CAJA'
    ? <span className="inline-block rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-brand-700">Caja chica</span>
    : <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-700">Reembolso</span>
}

function BoxDetail({ box: b, manager, onAction }: { box: PettyBox; manager: boolean; onAction: (k: Dialog['kind']) => void }) {
  const can = useCan()
  const cash = b.mode === 'CAJA'
  const kardex = useQuery({
    queryKey: ['petty-cash', 'kardex', b.store_id],
    queryFn: () => api<ApiList<KardexRow>>(`/petty-cash/${b.store_id}/kardex`),
  })
  const rows = kardex.data?.data ?? []
  const pct = cash && Number(b.fund) > 0 ? Math.max(0, Math.min(100, (Number(b.balance) / Number(b.fund)) * 100)) : 0
  const canAdd = can([UI.gastos], 'add')
  return (
    <>
      <div className="mb-3 rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{b.store_name}</h2><ModeTag mode={b.mode} />
          {cash && <span className="text-xs text-slate-500">desde el {fmtDate(b.opened_on ?? '')}</span>}
        </div>
        {!cash ? (
          <p className="mt-2 text-sm text-slate-600">
            Los gastos de esta sede se pagan primero y se reembolsan al cierre del mes, en <Link to="/gastos/rendiciones" className="font-medium text-brand-700 underline">Rendiciones</Link>.
            {!manager && ' Si quieres trabajar con caja chica, pídeselo al gerente.'}
          </p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Kpi label="Queda en la caja" strong bad={isLow(b)}>{money(b.balance)}</Kpi>
              <Kpi label="Fondo asignado">{money(b.fund)}</Kpi>
              <Kpi label="Gastado por reponer">{money(b.to_replenish)} <span className="text-xs font-normal text-slate-500">({b.to_replenish_count} {b.to_replenish_count === 1 ? 'gasto' : 'gastos'})</span></Kpi>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`Queda ${pct.toFixed(0)}% del fondo`}>
              <div className={`h-full rounded-full ${isLow(b) ? 'bg-rose-500' : 'bg-brand-600'}`} style={{ width: `${pct}%` }} />
            </div>
            {isLow(b) && !b.pending && <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">Queda poco en la caja. {b.to_replenish_count > 0 ? 'Es momento de pedir la reposición.' : 'El gerente puede aumentar el fondo.'}</p>}
            {b.pending && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              Reposición de <b>{money(b.pending.amount)}</b> pedida por {b.pending.add_by} el {fmtDateTime(b.pending.add_time)}: espera al gerente. Mientras tanto se puede seguir gastando lo que queda.
            </p>}
            {b.observed && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
              {b.observed.decided_by} observó la reposición: «{b.observed.observation}». Corrige los gastos y vuelve a pedirla.
            </p>}
            <LastCount count={b.count} canCount={canAdd || manager} />
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {cash && canAdd && <Link to="/gastos/nuevo"><Button><Plus size={15} /> Registrar gasto</Button></Link>}
          {cash && canAdd && !b.pending && b.to_replenish_count > 0 && <Button variant="secondary" onClick={() => onAction('request')}><Send size={15} /> Pedir reposición</Button>}
          {manager && b.pending && <Button onClick={() => onAction('review')}><HandCoins size={15} /> Revisar reposición</Button>}
          {manager && b.count?.status === 'PENDIENTE' && <Button onClick={() => onAction('resolve')}><Scale size={15} /> Decidir diferencia</Button>}
          {cash && (canAdd || manager) && <Button variant="secondary" onClick={() => onAction('count')}><ClipboardCheck size={15} /> Hacer arqueo</Button>}
          {manager && cash && <Button variant="secondary" onClick={() => onAction('fund')}><Coins size={15} /> Cambiar fondo</Button>}
          {manager && cash && !b.pending && b.count?.status !== 'PENDIENTE' && <Button variant="secondary" onClick={() => onAction('close')}><Undo2 size={15} /> Volver a reembolso</Button>}
          {manager && !cash && <Button onClick={() => onAction('open')}><Coins size={15} /> Pasar a caja chica</Button>}
        </div>
      </div>

      <CountHistory storeId={b.store_id} />
      <ErrorBox error={kardex.error} />
      {(cash || rows.length > 0) && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
          <h3 className="border-b border-slate-200 px-3 py-2 text-sm font-semibold">Movimientos de la caja</h3>
          <table className="rtable w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2">Movimiento</th><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Registrado por</th>
                <th className="px-3 py-2 text-right">Monto</th><th className="px-3 py-2 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {kardex.isPending ? <SkeletonRows cols={5} /> : rows.length === 0 ? <EmptyRow cols={5}>Todavía no hay movimientos.</EmptyRow> : rows.map((r) => (
                <tr key={`${r.kind}-${r.id}`} className="border-t border-slate-100 align-top">
                  <td className="px-3 py-2 max-sm:col-span-2">
                    <div className="font-medium">{r.kind === 'GASTO' ? r.detail : MOVE_TYPES[r.type] ?? r.type}</div>
                    <div className="text-xs text-slate-500">{r.kind === 'GASTO' ? r.type : methodText(r.detail)}</div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{fmtDate(r.date ?? '')}</td>
                  <td className="px-3 py-2">{r.by ?? '—'}</td>
                  <td className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${Number(r.amount) > 0 ? 'font-semibold text-emerald-700 dark:text-emerald-300' : ''}`}>{Number(r.amount) > 0 ? '+' : Number(r.amount) < 0 ? '−' : ''}{money(Math.abs(Number(r.amount)))}</td>
                  <td className="px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums">{money(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(kardex.data?.total ?? 0) > rows.length && <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">Se muestran los últimos {rows.length} de {kardex.data!.total} movimientos.</p>}
        </div>
      )}
    </>
  )
}

function Kpi({ label, strong, bad, children }: { label: string; strong?: boolean; bad?: boolean; children: ReactNode }) {
  return <div><div className="text-xs text-slate-500">{label}</div>
    <div className={`font-semibold tabular-nums ${strong ? 'text-2xl' : 'text-lg'} ${bad ? 'text-rose-700 dark:text-rose-300' : ''}`}>{children}</div></div>
}

const textArea = 'min-h-20 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm'

interface Hand { date: string; method: PayMethod; reference: string; note: string }
const newHand = (): Hand => ({ date: monthRange().to, method: 'EFECTIVO', reference: '', note: '' })
const handBody = (h: Hand) => ({ ...h, reference: h.reference.trim() || null, note: h.note.trim() || null })

function HandFields({ value: h, onChange }: { value: Hand; onChange: (h: Hand) => void }) {
  const upd = (p: Partial<Hand>) => onChange({ ...h, ...p })
  return <>
    <Field label="Fecha *"><Input type="date" value={h.date} max={monthRange().to} onChange={(e) => upd({ date: e.target.value })} /></Field>
    <Field label="Forma">
      <Select value={h.method} onChange={(e) => upd({ method: e.target.value as PayMethod })}>
        {PAY_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </Select>
    </Field>
    <Field label="Referencia"><Input value={h.reference} maxLength={64} onChange={(e) => upd({ reference: e.target.value })} placeholder="N.º de operación (opcional)" /></Field>
    <Field label="Nota"><Input value={h.note} maxLength={500} onChange={(e) => upd({ note: e.target.value })} placeholder="Opcional" /></Field>
  </>
}

/** Abrir la caja, cambiar su fondo o cerrarla. */
function MoneyDialog({ kind, box, onClose }: { kind: 'open' | 'fund' | 'close'; box: PettyBox; onClose: () => void }) {
  const changed = useExpensesChanged()
  const [fund, setFund] = useState(kind === 'fund' ? box.fund : '')
  const [hand, setHand] = useState(newHand)
  const diff = Number(fund || 0) - Number(box.fund)
  const save = useStamped(() => api(`/petty-cash/${box.store_id}/${kind}`, {
    method: 'POST', body: kind === 'close' ? handBody(hand) : { ...handBody(hand), fund },
  }), changed, onClose)
  if (save.showing) {
    return <RegisterProgress done={save.done} what={kind === 'open' ? 'abrir caja' : kind === 'fund' ? 'fondo de caja' : 'cerrar caja'} customer={box.store_name}
      details={[money(kind === 'close' ? box.balance : fund)]}
      saving={kind === 'close' ? 'Registrando la devolución del saldo' : 'Registrando la entrega del dinero'}
      opening={kind === 'close' ? 'La sede vuelve a trabajar con reembolso' : 'Volviendo a Caja chica…'} />
  }
  const short = kind === 'fund' && -diff > Number(box.balance)
  const ok = !!hand.date && hand.date <= monthRange().to && (kind === 'close' || (Number(fund) > 0 && (kind === 'open' || (diff !== 0 && !short))))
  return (
    <Modal open title={kind === 'open' ? 'Pasar a caja chica' : kind === 'fund' ? 'Cambiar el fondo' : 'Volver a reembolso'} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button disabled={!ok} onClick={save.run}><CheckCircle2 size={15} /> {kind === 'open' ? 'Entregar fondo' : kind === 'fund' ? 'Guardar fondo' : 'Cerrar caja'}</Button>
      </>}>
      <ErrorBox error={save.error} />
      <p className="mb-3 text-sm"><b>{box.store_name}</b></p>
      <p className="mb-3 text-sm text-slate-600">
        {kind === 'open' && 'Los gastos desde la fecha de entrega saldrán de este fondo y ya no irán a la rendición del mes. Los que ya están registrados se siguen reembolsando.'}
        {kind === 'fund' && <>Fondo actual: <b>{money(box.fund)}</b> · queda en la caja: <b>{money(box.balance)}</b>.</>}
        {kind === 'close' && <>La sede devuelve <b>{money(box.balance)}</b> y sus próximos gastos se reembolsarán con la rendición del mes. Los gastos hechos con la caja ya no se podrán cambiar.</>}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {kind !== 'close' && <Field label={kind === 'open' ? 'Fondo (S/) *' : 'Nuevo fondo (S/) *'} className="sm:col-span-2">
          <Input type="number" inputMode="decimal" step="0.01" min="0.01" autoFocus value={fund} onChange={(e) => setFund(e.target.value)} placeholder="Ej.: 300.00" className="tabular-nums" />
        </Field>}
        <HandFields value={hand} onChange={setHand} />
      </div>
      {kind === 'fund' && Number(fund) > 0 && diff !== 0 && <p className={`mt-3 text-sm ${short ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600'}`}>
        {short ? `En la caja no hay ${money(-diff)} para devolver. Entrega antes la reposición.` : diff > 0 ? <>Le entregas a la sede <b>{money(diff)}</b>.</> : <>La sede te devuelve <b>{money(-diff)}</b>.</>}
      </p>}
    </Modal>
  )
}

function RequestDialog({ box, onClose }: { box: PettyBox; onClose: () => void }) {
  const changed = useExpensesChanged()
  const [note, setNote] = useState('')
  const count = `${box.to_replenish_count} ${box.to_replenish_count === 1 ? 'gasto' : 'gastos'}`
  const send = useStamped(() => api(`/petty-cash/${box.store_id}/request`, { method: 'POST', body: { note: note.trim() || null } }), changed, onClose)
  if (send.showing) {
    return <RegisterProgress done={send.done} what="pedir reposición" customer={box.store_name} details={[count, money(box.to_replenish)]}
      saving="Avisando al gerente" opening="Volviendo a Caja chica…" />
  }
  return (
    <Modal open title="Pedir reposición" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button onClick={send.run}><Send size={15} /> Pedir {money(box.to_replenish)}</Button></>}>
      <ErrorBox error={send.error} />
      <p className="mb-3 text-sm"><b>{box.store_name}</b> · {count}</p>
      <p className="mb-3 text-sm text-slate-600">El gerente recibirá el pedido con el detalle de los gastos. Esos gastos ya no se podrán editar ni anular, salvo que el gerente lo observe.</p>
      <Field label="Nota para el gerente"><textarea className={textArea} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" /></Field>
    </Modal>
  )
}

function ReviewDialog({ move: m, onClose }: { move: PettyMove; onClose: () => void }) {
  const changed = useExpensesChanged()
  const [hand, setHand] = useState(newHand)
  const [text, setText] = useState('')
  const [observing, setObserving] = useState(false)
  const detail = useQuery({ queryKey: ['petty-cash', 'move', m.id], queryFn: () => api<ApiResponse<PettyMoveDetail>>(`/petty-cash-moves/${m.id}`).then((r) => r.data) })
  const pay = useStamped(() => api(`/petty-cash-moves/${m.id}/deliver`, { method: 'POST', body: handBody(hand) }), changed, onClose)
  const obs = useStamped(() => api(`/petty-cash-moves/${m.id}/observe`, { method: 'POST', body: { observation: text.trim() } }), changed, onClose)
  if (pay.showing || obs.showing) {
    return <RegisterProgress done={pay.done || obs.done} what={pay.showing ? 'reponer caja' : 'observar reposición'} customer={m.store_name} details={[money(m.amount)]}
      saving={pay.showing ? 'Registrando la entrega del dinero' : 'Avisando a la sede y liberando sus gastos'} opening="Volviendo a Caja chica…" />
  }
  return (
    <Modal open wide title="Reposición de caja chica" onClose={onClose}
      footer={observing ? <>
        <Button variant="secondary" onClick={() => setObserving(false)}>Atrás</Button>
        <Button disabled={text.trim().length < 3} onClick={obs.run}>Devolver con observación</Button>
      </> : <>
        <Button variant="secondary" className="mr-auto" onClick={() => setObserving(true)}><MessageSquareWarning size={15} /> Observar</Button>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button disabled={!hand.date || hand.date > monthRange().to || !detail.data} onClick={pay.run}><HandCoins size={15} /> Entregar {money(m.amount)}</Button>
      </>}>
      <ErrorBox error={pay.error ?? obs.error ?? detail.error} />
      <p className="mb-3 text-sm"><b>{m.store_name}</b> · pedida por {m.add_by} el {fmtDateTime(m.add_time)}{m.note && <span className="block text-slate-600">«{m.note}»</span>}</p>
      <ul className="mb-4 max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-sm">
        {detail.isPending ? <li className="px-3 py-2 text-slate-500">Cargando los gastos…</li> : detail.data?.expenses.map((e) => (
          <li key={e.id} className="flex items-start justify-between gap-3 px-3 py-2">
            <div className="min-w-0"><div className="font-medium break-words">{e.description}</div>
              <div className="text-xs text-slate-500">{[fmtDate(e.date), e.category, voucherText(e), e.payee].filter(Boolean).join(' · ')}</div></div>
            <div className="shrink-0 font-semibold tabular-nums">{money(e.amount)}</div>
          </li>
        ))}
        <li className="flex justify-between bg-slate-50 px-3 py-2 font-semibold"><span>Total</span><span className="tabular-nums">{money(m.amount)}</span></li>
      </ul>
      {observing
        ? <Field label="Observación *"><textarea className={textArea} autoFocus value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Ej.: falta la boleta del gasto de limpieza" /></Field>
        : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><HandFields value={hand} onChange={setHand} /></div>}
    </Modal>
  )
}
