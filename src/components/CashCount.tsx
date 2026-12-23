import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, ClipboardCheck, Scale } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { COINS, COUNT_STATUS, diffText, useExpensesChanged, type CashCount, type PettyBox } from '../lib/expenses'
import { fmtDateTime, money } from '../lib/format'
import { useStamped } from '../lib/registerProgress'
import type { ApiList } from '../lib/types'
import RegisterProgress from './RegisterProgress'
import { Button, ErrorBox, Field, Input, Modal } from './ui'

/* Arqueo de caja chica: contar billetes y monedas, comparar con el saldo, y la decisión del gerente si no coincide. */

const textArea = 'min-h-20 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm'
const tone = (d: number) => (d === 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300')
const coinLabel = (c: string) => (Number(c) < 1 ? `S/ ${c}` : `S/ ${Number(c)}`)

export function CountDialog({ box, onClose }: { box: PettyBox; onClose: () => void }) {
  const changed = useExpensesChanged()
  const [qty, setQty] = useState<Record<string, string>>({})
  const [digital, setDigital] = useState('')
  const [note, setNote] = useState('')
  // en céntimos, para que las sumas de monedas salgan exactas
  const cents = (v: string | number) => Math.round(Number(v || 0) * 100)
  const counted = COINS.reduce((s, c) => s + cents(c) * Number(qty[c] || 0), cents(digital))
  const diff = counted - cents(box.balance)
  const touched = digital !== '' || Object.values(qty).some((v) => v !== '')
  const save = useStamped(() => api(`/petty-cash/${box.store_id}/count`, {
    method: 'POST',
    body: {
      detail: Object.fromEntries(Object.entries(qty).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])),
      digital: digital || '0', expected: box.balance, note: note.trim() || null,
    },
  }), changed, onClose)
  if (save.showing) {
    return <RegisterProgress done={save.done} what="arqueo" customer={box.store_name} details={[money(counted / 100), diffText(diff / 100)]}
      saving="Guardando el conteo" opening={diff ? 'El gerente decidirá sobre la diferencia' : 'La caja cuadra'} />
  }
  const ok = (touched || cents(box.balance) === 0) && Number(digital || 0) >= 0 && (diff === 0 || note.trim().length >= 3)
  return (
    <Modal open wide title="Arqueo de caja" onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button disabled={!ok} onClick={save.run}><ClipboardCheck size={15} /> Guardar arqueo</Button>
      </>}>
      <ErrorBox error={save.error} />
      <p className="mb-3 text-sm"><b>{box.store_name}</b> · escribe cuántos billetes y monedas hay de cada uno.</p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        {COINS.map((c, i) => (
          <label key={c} className="flex items-center gap-2 text-sm">
            <span className="w-16 shrink-0 font-medium tabular-nums">{coinLabel(c)}</span>
            <Input inputMode="numeric" autoFocus={i === 0} maxLength={5} value={qty[c] ?? ''} placeholder="0" aria-label={`Cantidad de ${coinLabel(c)}`}
              onChange={(e) => setQty((q) => ({ ...q, [c]: e.target.value.replace(/\D/g, '') }))} className="min-w-0 text-right tabular-nums" />
          </label>
        ))}
      </div>
      <Field label="En Yape o cuenta (S/)" className="mt-3 sm:w-1/2">
        <Input type="number" inputMode="decimal" min="0" step="0.01" value={digital} onChange={(e) => setDigital(e.target.value)} placeholder="Si parte del fondo no está en efectivo" className="tabular-nums" />
      </Field>
      <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-500/10">
        <div><dt className="text-xs text-slate-500">Debe haber</dt><dd className="font-semibold tabular-nums">{money(box.balance)}</dd></div>
        <div><dt className="text-xs text-slate-500">Contado</dt><dd className="font-semibold tabular-nums">{money(counted / 100)}</dd></div>
        <div aria-live="polite"><dt className="text-xs text-slate-500">Resultado</dt><dd className={`font-semibold tabular-nums ${touched ? tone(diff) : ''}`}>{touched ? diffText(diff / 100) : '—'}</dd></div>
      </dl>
      {touched && diff !== 0 && <p className="mt-2 text-xs text-slate-500">Revisa que no falte registrar algún gasto. Al guardar, el gerente decidirá qué hacer; mientras tanto el saldo no cambia.</p>}
      <Field label={touched && diff !== 0 ? 'Explica la diferencia *' : 'Nota'} className="mt-3">
        <textarea className={textArea} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={touched && diff !== 0 ? 'Ej.: se dio mal un vuelto' : 'Opcional'} />
      </Field>
    </Modal>
  )
}

export function ResolveDialog({ box, count: c, onClose }: { box: PettyBox; count: CashCount; onClose: () => void }) {
  const changed = useExpensesChanged()
  const [action, setAction] = useState<'AJUSTAR' | 'MANTENER'>('MANTENER')
  const [note, setNote] = useState('')
  const save = useStamped(() => api(`/petty-cash-counts/${c.id}/resolve`, { method: 'POST', body: { action, note: note.trim() || null } }), changed, onClose)
  const diff = Number(c.difference)
  if (save.showing) {
    return <RegisterProgress done={save.done} what="resolver arqueo" customer={box.store_name} details={[diffText(diff)]}
      saving={action === 'AJUSTAR' ? 'Ajustando el saldo y el fondo' : 'Avisando a la sede'} opening="Volviendo a Caja chica…" />
  }
  const options = [
    ['MANTENER', 'Mantener el saldo', diff < 0 ? 'La sede debe reponer o aclarar lo que falta.' : 'La sede debe aclarar o retirar lo que sobra.'],
    ['AJUSTAR', 'Ajustar a lo contado', `El saldo pasa a ${money(Number(box.balance) + diff)} y el fondo a ${money(Math.max(0, Number(box.fund) + diff))}. Para volver al fondo anterior, usa después «Cambiar fondo».`],
  ] as const
  return (
    <Modal open title="Arqueo con diferencia" onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button disabled={action === 'MANTENER' && note.trim().length < 3} onClick={save.run}><CheckCircle2 size={15} /> Guardar decisión</Button>
      </>}>
      <ErrorBox error={save.error} />
      <p className="text-sm"><b>{box.store_name}</b> · contado por {c.add_by} el {fmtDateTime(c.add_time)}</p>
      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-500/10">
        Debía haber <b>{money(c.expected)}</b> y se contó <b>{money(c.counted)}</b>: <b className={tone(diff)}>{diffText(diff)}</b>
        <span className="block text-slate-600">«{c.note}»</span>
        <span className="mt-1 block text-xs text-slate-500">{detailText(c)}</span>
      </p>
      <fieldset className="my-3 space-y-2">
        <legend className="sr-only">Qué hacer con la diferencia</legend>
        {options.map(([v, label, hint]) => (
          <label key={v} className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm ${action === v ? 'border-brand-600 bg-brand-50' : 'border-slate-200'}`}>
            <input type="radio" name="decision" className="mt-1" checked={action === v} onChange={() => setAction(v)} />
            <span><b>{label}</b><span className="block text-xs text-slate-600">{hint}</span></span>
          </label>
        ))}
      </fieldset>
      <Field label={action === 'MANTENER' ? 'Indicación para la sede *' : 'Nota para la sede'}>
        <textarea className={textArea} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={action === 'MANTENER' ? 'Ej.: repongan lo que falta y vuelvan a contar' : 'Opcional'} />
      </Field>
    </Modal>
  )
}

const detailText = (c: CashCount) => [
  ...COINS.filter((k) => c.detail[k]).map((k) => `${c.detail[k]} × ${coinLabel(k)}`), ...(Number(c.digital) > 0 ? [`${money(c.digital)} en Yape o cuenta`] : []),
].join(' · ') || 'Caja vacía'

export function CountHistory({ storeId }: { storeId: number }) {
  const q = useQuery({ queryKey: ['petty-cash', 'counts', storeId], queryFn: () => api<ApiList<CashCount>>(`/petty-cash/${storeId}/counts`) })
  const rows = q.data?.data ?? []
  if (q.error) return <ErrorBox error={q.error} />
  if (rows.length === 0) return null
  return (
    <section className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
      <h3 className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 text-sm font-semibold"><Scale size={15} /> Arqueos</h3>
      <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto text-sm">
        {rows.map((c) => (
          <li key={c.id} className={`px-3 py-2 ${c.status === 'REEMPLAZADO' ? 'opacity-60' : ''}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className={`font-semibold tabular-nums ${tone(Number(c.difference))}`}>{diffText(c.difference)}</span>
              <span className="text-xs text-slate-500">{COUNT_STATUS[c.status]}</span>
            </div>
            <div className="text-xs text-slate-600">Contado {money(c.counted)} de {money(c.expected)} · {c.add_by} · {fmtDateTime(c.add_time)}</div>
            <div className="text-xs text-slate-500">{detailText(c)}</div>
            {c.note && <div className="text-xs text-slate-600">«{c.note}»</div>}
            {c.decided_by && <div className="text-xs text-slate-600">{c.decided_by} · {fmtDateTime(c.decided_time)}{c.decision_note && <>: «{c.decision_note}»</>}</div>}
          </li>
        ))}
      </ul>
      {(q.data?.total ?? 0) > rows.length && <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">Se muestran los últimos {rows.length} de {q.data!.total} arqueos.</p>}
    </section>
  )
}

/** Resultado del último arqueo, o la diferencia que espera al gerente. */
export function LastCount({ count: c, canCount }: { count: CashCount | null; canCount: boolean }) {
  if (!c) return canCount ? <p className="mt-2 text-xs text-slate-500">Todavía no se ha hecho un arqueo de esta caja.</p> : null
  if (c.status === 'PENDIENTE') {
    return <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" /><span>Arqueo del {fmtDateTime(c.add_time)}: <b>{diffText(c.difference)}</b>. Espera la decisión del gerente.</span></p>
  }
  if (c.status === 'MANTENIDO') {
    return <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" /><span>En el último arqueo: <b>{diffText(c.difference)}</b>. {c.decided_by} indicó: «{c.decision_note}». Cuando esté resuelto, vuelvan a contar.</span></p>
  }
  return <p className="mt-2 text-xs text-slate-500">Último arqueo: {fmtDateTime(c.add_time)} · {diffText(c.difference)}{c.status === 'AJUSTADO' ? ', saldo ajustado' : ''}</p>
}
