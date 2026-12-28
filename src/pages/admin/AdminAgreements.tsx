import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Pencil, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Badge, Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader } from '../../components/ui'
import { ApiError, api } from '../../lib/api'
import { fmtDate } from '../../lib/format'
import { UI, useCan } from '../../lib/permissions'
import { toast } from '../../lib/toast'
import type { AgreementAdmin, ApiList } from '../../lib/types'

type Input_ = Omit<AgreementAdmin, 'id' | 'incomplete'>
const empty: Input_ = {
  type: 'E', name: '', shortname: '', companycode: '', discountcode: '', discountday: 1, collection_format: 'ME',
  start_date: null, end_date: null, active: true,
}

export default function AdminAgreements() {
  const can = useCan()
  const [editing, setEditing] = useState<AgreementAdmin | 'new' | null>(null)
  const list = useQuery({ queryKey: ['admin', 'agreements'], queryFn: () => api<ApiList<AgreementAdmin>>('/admin/agreements').then((r) => r.data) })

  return (
    <>
      <PageHeader title="Convenios" subtitle="Convenios de descuento por planilla (UGEL, DRE…)"
        actions={can([UI.convenios], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nuevo convenio</Button>} />
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Abreviatura</th><th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Cód. empresa</th>
              <th className="px-3 py-2">Cód. descuento</th><th className="px-3 py-2 text-right">Día de descuento</th><th className="px-3 py-2">Vigencia</th>
              <th className="px-3 py-2">Estado</th><th className="w-12" />
            </tr>
          </thead>
          <tbody>
            {list.data?.map((a) => (
              <tr key={a.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-medium">{a.shortname}</td>
                <td className="px-3 py-2">{a.name}</td>
                <td className="px-3 py-2 font-mono text-xs">{a.companycode || '—'}</td>
                <td className="px-3 py-2 font-mono text-xs">{a.discountcode || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{a.discountday}</td>
                <td className="px-3 py-2 text-slate-600">{a.start_date ? fmtDate(a.start_date) : '—'}{a.end_date ? ` al ${fmtDate(a.end_date)}` : ''}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <Badge ok={a.active}>{a.active ? 'Activo' : 'Inactivo'}</Badge>
                    {a.active && a.incomplete && <span title="Faltan códigos para la planilla"><AlertTriangle size={15} className="text-amber-600" /></span>}
                  </div>
                </td>
                <td className="px-3 py-2 text-right">
                  {can([UI.convenios], 'edit') && (
                    <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(a)} title="Editar"><Pencil size={15} /></button>
                  )}
                </td>
              </tr>
            ))}
            {list.data?.length === 0 && <EmptyRow cols={8}>No hay convenios.</EmptyRow>}
          </tbody>
        </table>
      </div>
      {editing && <AgreementForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function AgreementForm({ item, onClose }: { item: AgreementAdmin | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState<Input_>(() => (item ? { ...empty, ...item } : empty))
  const set = <K extends keyof Input_>(k: K, v: Input_[K]) => setForm((f) => ({ ...f, [k]: v }))
  const save = useMutation({
    mutationFn: () => api(item ? `/admin/agreements/${item.id}` : '/admin/agreements', { method: item ? 'PUT' : 'POST', body: form }),
    onSuccess: () => {
      toast.success(item ? 'Convenio actualizado' : 'Convenio creado')
      qc.invalidateQueries({ queryKey: ['admin'] })
      qc.invalidateQueries({ queryKey: ['agreements'] })
      onClose()
    },
  })
  const err = (f: string) => (save.error instanceof ApiError ? save.error.errors?.find((e) => e.field === f)?.message : undefined)
  return (
    <Modal wide open title={item ? `Convenio ${item.shortname}` : 'Nuevo convenio'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="agreement-form" disabled={save.isPending}>Guardar</Button></>}>
      <form id="agreement-form" className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <Field label="Nombre *" error={err('name')}><Input required minLength={2} maxLength={64} value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Abreviatura *" error={err('shortname')}><Input required maxLength={24} value={form.shortname} onChange={(e) => set('shortname', e.target.value.toUpperCase())} placeholder="UGELCP" /></Field>
        <Field label="Código de empresa" error={err('companycode')}><Input maxLength={3} value={form.companycode} onChange={(e) => set('companycode', e.target.value)} /></Field>
        <Field label="Código de descuento" error={err('discountcode')}><Input maxLength={4} value={form.discountcode} onChange={(e) => set('discountcode', e.target.value)} /></Field>
        <Field label="Día de descuento" error={err('discountday')}><Input type="number" min={1} max={31} value={form.discountday} onChange={(e) => set('discountday', Number(e.target.value))} /></Field>
        <Field label="Formato de planilla" error={err('collection_format')}><Input maxLength={3} value={form.collection_format} onChange={(e) => set('collection_format', e.target.value.toUpperCase())} /></Field>
        <Field label="Inicio"><Input type="date" value={form.start_date ?? ''} onChange={(e) => set('start_date', e.target.value || null)} /></Field>
        <Field label="Fin" error={err('end_date')}><Input type="date" value={form.end_date ?? ''} onChange={(e) => set('end_date', e.target.value || null)} /></Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand-600" checked={form.active} onChange={(e) => set('active', e.target.checked)} /> Activo
        </label>
      </form>
    </Modal>
  )
}
