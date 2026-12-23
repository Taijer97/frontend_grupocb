import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Save, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, ErrorBox, Input, PageHeader } from '../components/ui'
import { useTabDirty } from '../lib/tabs'
import { api } from '../lib/api'
import { useExpenseCategories, type ExpenseCategory } from '../lib/expenses'
import { UI, useCan } from '../lib/permissions'
import { toast } from '../lib/toast'
import type { ApiList } from '../lib/types'

/** Gastos › Categorías: la lista que se elige al registrar un gasto. Las que ya tienen gastos no se borran: se desactivan. */

type Row = { id?: number; name: string; active: boolean }

export default function ExpenseCategories() {
  const qc = useQueryClient()
  const can = useCan()
  const editable = can([UI.gastos], 'edit')
  const q = useExpenseCategories()
  const [rows, setRows] = useState<Row[]>([])
  const [dirty, setDirty] = useState(false)
  useTabDirty(dirty)
  useEffect(() => { if (q.data && !dirty) setRows(q.data.map((c) => ({ id: c.id, name: c.name, active: c.active }))) }, [q.data, dirty])

  const change = (fn: (rs: Row[]) => Row[]) => { setRows(fn); setDirty(true) }
  const upd = (i: number, p: Partial<Row>) => change((rs) => rs.map((r, k) => (k === i ? { ...r, ...p } : r)))
  const move = (i: number, d: -1 | 1) => change((rs) => {
    const n = [...rs]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    return n
  })

  const save = useMutation({
    mutationFn: () => api<ApiList<ExpenseCategory>>('/expense-categories', { method: 'PUT', body: rows.map((r) => ({ ...r, name: r.name.trim() })) }),
    onSuccess: (r) => {
      qc.setQueryData(['expense-categories'], r.data)
      setDirty(false)
      toast.success('Categorías guardadas')
    },
  })
  const names = rows.map((r) => r.name.trim().toLowerCase())
  const problem = names.some((n) => !n) ? 'Hay una categoría sin nombre'
    : new Set(names).size !== names.length ? 'Hay categorías con el mismo nombre' : null

  return (
    <>
      <PageHeader title="Categorías de gasto"
        subtitle="Las que se eligen al registrar un gasto, en este orden. Una categoría que ya tiene gastos no se borra: se desactiva y deja de aparecer al registrar."
        actions={<>
          <Link to="/gastos"><Button variant="secondary"><ArrowLeft size={15} /> Gastos</Button></Link>
          {editable && <Button disabled={!dirty || !!problem || save.isPending} title={problem ?? undefined} onClick={() => save.mutate()}><Save size={15} /> Guardar</Button>}
        </>} />
      <ErrorBox error={q.error ?? save.error} />
      {problem && dirty && <p className="mb-3 text-sm text-amber-700">{problem}</p>}
      <div className="max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <ul>
          {rows.map((r, i) => (
            <li key={r.id ?? `n${i}`} className="flex items-center gap-2 border-t border-slate-100 px-3 py-2 first:border-t-0">
              <div className="flex flex-col">
                <button type="button" disabled={!editable || i === 0} onClick={() => move(i, -1)} className="rounded p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30" aria-label="Subir"><ArrowUp size={14} /></button>
                <button type="button" disabled={!editable || i === rows.length - 1} onClick={() => move(i, 1)} className="rounded p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30" aria-label="Bajar"><ArrowDown size={14} /></button>
              </div>
              <Input value={r.name} maxLength={64} disabled={!editable} onChange={(e) => upd(i, { name: e.target.value })} aria-label="Nombre" className={r.active ? '' : 'text-slate-400 line-through'} />
              <label className="flex shrink-0 items-center gap-1.5 text-sm text-slate-600">
                <input type="checkbox" checked={r.active} disabled={!editable} onChange={(e) => upd(i, { active: e.target.checked })} /> Activa
              </label>
              <button type="button" disabled={!editable} onClick={() => change((rs) => rs.filter((_, k) => k !== i))}
                className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Quitar" title="Quitar (si ya tiene gastos, se desactiva)"><Trash2 size={15} /></button>
            </li>
          ))}
          {rows.length === 0 && q.data && <li className="px-3 py-8 text-center text-sm text-slate-500">Aún no hay categorías.</li>}
        </ul>
        {editable && (
          <div className="border-t border-slate-200 p-3">
            <Button variant="secondary" onClick={() => change((rs) => [...rs, { name: '', active: true }])}><Plus size={15} /> Agregar categoría</Button>
          </div>
        )}
      </div>
    </>
  )
}
