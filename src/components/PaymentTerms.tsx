import { isoDate, money } from '../lib/format'
import { MAX_QUOTAS, termProblem, termRows, type Quota, type Terms } from '../lib/schedule'
import { Button, Field, Input, Select } from './ui'

/** Fechas y montos de cada cuota. Sin `amounts`, solo se cambian las fechas. */
export function QuotaRows({ rows, onChange, amounts = true }: { rows: Quota[]; onChange: (r: Quota[]) => void; amounts?: boolean }) {
  const set = (i: number, p: Partial<Quota>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...p } : r)))
  return (
    <div className="max-h-72 space-y-2 overflow-y-auto">
      {rows.map((r, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="w-16 shrink-0 text-slate-500">Cuota {i + 1}</span>
          <Input type="date" required className="!w-40" aria-label={`Vencimiento de la cuota ${i + 1}`} value={r.date} onChange={(e) => set(i, { date: e.target.value })} />
          {amounts ? <Input required inputMode="decimal" pattern="[0-9]{1,6}([.][0-9]{1,2})?" title="Monto con hasta 2 decimales, por ejemplo 150.50" className="!w-28 text-right tabular-nums"
            aria-label={`Monto de la cuota ${i + 1}`} value={r.amount} onChange={(e) => set(i, { amount: e.target.value.replace(',', '.') })} /> : <span className="tabular-nums">{money(r.amount)}</span>}
        </div>
      ))}
    </div>
  )
}

/** Cómo se paga una factura: al contado o al crédito, con sus cuotas. `locked`: el monto por cobrar ya está decidido y solo se reparte. */
export function PaymentTerms({ value: t, onChange, total, base = isoDate(), locked = false }: { value: Terms; onChange: (t: Terms) => void; total: number; base?: string; locked?: boolean }) {
  const rows = termRows(t, total)
  const problem = termProblem(t, total, base)
  const set = (p: Partial<Terms>) => onChange({ ...t, custom: null, ...p })
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Pago *"><Select value={t.credit ? 'credit' : 'cash'} disabled={locked} onChange={(e) => set({ credit: e.target.value === 'credit' })}>
          <option value="cash">Al contado</option><option value="credit">Al crédito</option></Select></Field>
        {t.credit && <>
          {!locked && <Field label="Paga hoy S/"><Input inputMode="decimal" pattern="[0-9]{1,6}([.][0-9]{1,2})?" title="Monto con hasta 2 decimales" className="text-right tabular-nums" placeholder="0.00"
            value={t.initial} onChange={(e) => set({ initial: e.target.value.replace(',', '.') })} /></Field>}
          <Field label="Cuotas *"><Input inputMode="numeric" required maxLength={2} value={t.n}
            onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); set({ n: Number(v) > MAX_QUOTAS ? String(MAX_QUOTAS) : v }) }} /></Field>
          <Field label="Vence la primera *"><Input type="date" required value={t.first} onChange={(e) => set({ first: e.target.value })} /></Field>
        </>}
      </div>
      {t.credit && total > 0 && <>
        <QuotaRows rows={rows} onChange={(custom) => onChange({ ...t, custom })} />
        {problem ? <p className="text-xs text-amber-700">{problem}{t.custom && <Button type="button" variant="ghost" className="ml-2" onClick={() => set({})}>Repartir de nuevo</Button>}</p>
          : <p className="text-xs text-slate-500">Queda por cobrar <b>{money(rows.reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0) / 100)}</b>.</p>}
      </>}
    </div>
  )
}
