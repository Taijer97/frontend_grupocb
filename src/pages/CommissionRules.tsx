import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Save, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, ErrorBox, Input, PageHeader, Select } from '../components/ui'
import { api } from '../lib/api'
import { useCan, UI } from '../lib/permissions'
import { toast } from '../lib/toast'
import type { ApiList } from '../lib/types'

interface Rule { id?: number | null; agreement_id: number | null; agreement?: string | null; rate_percent: string; valid_from: string; note: string | null }

/** Comisiones e Incentivos › Porcentajes: % general y por convenio, con fecha desde la que rige. */
export default function CommissionRules() {
  const qc = useQueryClient()
  const can = useCan()
  const editable = can([UI.comisiones], 'edit')
  const q = useQuery({ queryKey: ['icm-rules'], queryFn: () => api<Rule[]>('/icm/rules') })
  const agreements = useQuery({ queryKey: ['agreements'], queryFn: () => api<ApiList<{ id: number; name: string; shortname: string | null }>>('/agreements') })
  const [rules, setRules] = useState<Rule[]>([])
  useEffect(() => { if (q.data) setRules(q.data) }, [q.data])
  const save = useMutation({
    mutationFn: () => api<Rule[]>('/icm/rules', { method: 'PUT', body: { rules: rules.map((r) => ({ ...r, rate_percent: r.rate_percent || '0' })) } }),
    onSuccess: (d) => { qc.setQueryData(['icm-rules'], d); qc.invalidateQueries({ queryKey: ['icm-statement'] }); qc.invalidateQueries({ queryKey: ['icm-summary'] }); toast.success('Porcentajes guardados') },
  })
  const upd = (i: number, patch: Partial<Rule>) => setRules((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)))
  const add = (general: boolean) => setRules((rs) => [...rs, { agreement_id: general ? null : (agreements.data?.data[0]?.id ?? null), rate_percent: '', valid_from: new Date().toISOString().slice(0, 10), note: null }])
  const dirty = JSON.stringify(rules) !== JSON.stringify(q.data ?? [])
  const hasGeneral = rules.some((r) => r.agreement_id === null)

  return (
    <>
      <PageHeader title="Porcentajes de comisión" subtitle="La regla del convenio tiene prioridad sobre la general. Cada regla rige desde su fecha; para cambiar un % agrega una regla nueva con otra fecha y el historial se conserva."
        actions={<Button disabled={!dirty || !editable || save.isPending} onClick={() => save.mutate()}><Save size={15} /> Guardar</Button>} />
      <ErrorBox error={q.error ?? save.error} />
      {!hasGeneral && q.data && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">Sin regla general, los créditos de convenios sin regla propia tienen 0% de comisión.</p>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Aplica a</th><th className="px-3 py-2">% comisión</th><th className="px-3 py-2">Rige desde</th><th className="px-3 py-2">Nota</th><th className="w-10" /></tr>
          </thead>
          <tbody>
            {rules.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="px-3 py-1.5">
                  <Select value={r.agreement_id ?? ''} disabled={!editable} onChange={(e) => upd(i, { agreement_id: e.target.value ? Number(e.target.value) : null })} aria-label="Aplica a">
                    <option value="">General (todos los convenios)</option>
                    {agreements.data?.data.map((a) => <option key={a.id} value={a.id}>{a.shortname || a.name} · #{a.id}</option>)}
                  </Select>
                </td>
                <td className="px-3 py-1.5"><div className="relative w-28"><Input type="number" min={0} max={100} step="0.01" value={r.rate_percent} disabled={!editable}
                  onChange={(e) => upd(i, { rate_percent: e.target.value })} className="pr-7 text-right" aria-label="Porcentaje" /><span className="absolute top-2 right-2.5 text-sm text-slate-400">%</span></div></td>
                <td className="px-3 py-1.5"><Input type="date" value={r.valid_from} disabled={!editable} onChange={(e) => upd(i, { valid_from: e.target.value })} aria-label="Rige desde" /></td>
                <td className="px-3 py-1.5"><Input value={r.note ?? ''} maxLength={128} disabled={!editable} onChange={(e) => upd(i, { note: e.target.value })} aria-label="Nota" /></td>
                <td className="px-2"><button type="button" disabled={!editable} onClick={() => setRules((rs) => rs.filter((_, k) => k !== i))} className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Quitar"><Trash2 size={15} /></button></td>
              </tr>
            ))}
            {rules.length === 0 && q.data && <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-500">Aún no hay porcentajes. Agrega la regla general.</td></tr>}
          </tbody>
        </table>
        {editable && (
          <div className="flex gap-2 border-t border-slate-200 p-3">
            <Button variant="secondary" onClick={() => add(true)}><Plus size={15} /> Regla general</Button>
            <Button variant="secondary" onClick={() => add(false)}><Plus size={15} /> Regla por convenio</Button>
          </div>
        )}
      </div>
    </>
  )
}
