import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import UbigeoPicker from '../components/UbigeoPicker'
import { Button, ConfirmDialog, ErrorBox, Field, Input, Modal, PageHeader, Select } from '../components/ui'
import { api } from '../lib/api'
import { useAgreements } from '../lib/catalog'
import type { Ubigeo, Workcenter } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'
import Grid, { Cut } from '../components/Grid'
import { useGrid, type GridCol } from '../lib/useGrid'

export default function Workcenters() {
  const can = useCan()
  const qc = useQueryClient()
  const agreements = useAgreements()
  const [editing, setEditing] = useState<Workcenter | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Workcenter | null>(null)
  const columns: GridCol<Workcenter>[] = [
    { key: 'agreement', label: 'Convenio', cell: (w) => <span className="text-xs font-medium text-slate-600">{w.agreement}</span> },
    { key: 'name', label: 'Nombre', title: true, filter: { kind: 'text', param: 'name' }, cell: (w) => <span className="font-medium text-slate-800">{w.name}</span> },
    { key: 'district', label: 'Distrito', filter: { kind: 'text', param: 'district' }, cell: (w) => <span title={w.ubigeo?.label}>{w.ubigeo?.district ?? '—'}</span> },
    { key: 'address', label: 'Dirección', filter: { kind: 'text', param: 'address' }, cell: (w) => <Cut text={w.address} max="sm:max-w-64" /> },
    { key: 'reference', label: 'Referencia', filter: { kind: 'text', param: 'reference' }, cell: (w) => <Cut text={w.reference} max="sm:max-w-48" /> },
    {
      key: 'teachers', label: 'Docentes', align: 'right', filter: { kind: 'range', min: 'teachers_min', max: 'teachers_max', integer: true },
      cell: (w) => (w.teachers > 0 && !can([UI.docentes]) ? w.teachers : w.teachers > 0
        ? <Link to={`/bd/docentes?institucion=${w.id}`} className="inline-flex items-center gap-1 text-brand-700 hover:underline"><Users size={13} /> {w.teachers}</Link>
        : '—'),
    },
    {
      key: 'actions', label: '', action: true,
      cell: (w) => (
        <div className="flex justify-end gap-1">
          {can([UI.instituciones], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(w)} title="Editar" aria-label={`Editar ${w.name}`}><Pencil size={15} /></button>}
          {w.teachers === 0 && can([UI.instituciones], 'delete') && <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setDeleting(w)} title="Eliminar" aria-label={`Eliminar ${w.name}`}><Trash2 size={15} /></button>}
        </div>
      ),
    },
  ]
  const g = useGrid<Workcenter>({
    id: 'workcenters', queryKey: ['workcenters'], path: '/workcenters', columns, sort: 'name',
    quick: [{ key: 'agreement_id', label: 'Convenio', filter: { kind: 'list', param: 'agreement_id', options: (agreements.data ?? []).map((a) => ({ value: String(a.id), label: `${a.shortname} — ${a.name}` })), all: 'Todos los convenios' } }],
  })
  const del = useMutation({
    mutationFn: (id: number) => api(`/workcenters/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Institución eliminada'); setDeleting(null); qc.invalidateQueries({ queryKey: ['workcenters'] }) },
  })

  return (
    <>
      <PageHeader title="Instituciones educativas" subtitle="Centros de trabajo de los docentes, cada uno dentro de un convenio."
        actions={can([UI.instituciones], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nueva institución</Button>} />
      <ErrorBox error={del.error} />
      <Grid g={g} label="Instituciones educativas" noun={['institución', 'instituciones']} placeholder="Nombre, dirección o referencia" empty="Todavía no hay instituciones." />
      {editing && <WorkcenterForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={deleting !== null} message={`¿Eliminar la institución "${deleting?.name}"?`}
        onCancel={() => { setDeleting(null); del.reset() }} onConfirm={() => deleting && del.mutate(deleting.id)} busy={del.isPending} />
    </>
  )
}

export function WorkcenterForm({ item, onClose, onSaved, defaultAgreementId }: {
  item: Workcenter | null
  onClose: () => void
  onSaved?: (w: Workcenter) => void
  defaultAgreementId?: number | null
}) {
  const qc = useQueryClient()
  const agreements = useAgreements()
  const [form, setForm] = useState({
    agreement_id: String(item?.agreement_id ?? defaultAgreementId ?? ''), name: item?.name ?? '', address: item?.address ?? '', reference: item?.reference ?? '',
  })
  const [ubigeo, setUbigeo] = useState<Ubigeo | null>(item?.ubigeo ?? null)
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const save = useMutation({
    mutationFn: () => {
      if (!ubigeo) throw new Error('Elige el distrito de la institución.')
      return api<Workcenter>(item ? `/workcenters/${item.id}` : '/workcenters', {
        method: item ? 'PUT' : 'POST', body: { ...form, agreement_id: Number(form.agreement_id), ubigeo_id: ubigeo.id },
      })
    },
    onSuccess: (w) => {
      toast.success(item ? 'Institución actualizada' : 'Institución creada')
      qc.invalidateQueries({ queryKey: ['workcenters'] })
      onSaved?.(w)
      onClose()
    },
  })
  return (
    <Modal wide open title={item ? 'Editar institución educativa' : 'Nueva institución educativa'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="workcenter-form" disabled={save.isPending}>Guardar</Button></>}>
      <form id="workcenter-form" className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e: FormEvent) => { e.preventDefault(); e.stopPropagation(); save.mutate() }}>
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <Field label="Convenio *">
          <Select value={form.agreement_id} onChange={(e) => set('agreement_id', e.target.value)} required>
            <option value="">Elige…</option>
            {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname} — {a.name}</option>)}
          </Select>
        </Field>
        <Field label="Nombre *"><Input value={form.name} onChange={(e) => set('name', e.target.value.toUpperCase())} required minLength={2} maxLength={256} /></Field>
        <Field label="Distrito *" className="sm:col-span-2"><UbigeoPicker value={ubigeo} onChange={setUbigeo} /></Field>
        <Field label="Dirección"><Input value={form.address} onChange={(e) => set('address', e.target.value.toUpperCase())} maxLength={256} /></Field>
        <Field label="Referencia"><Input value={form.reference} onChange={(e) => set('reference', e.target.value.toUpperCase())} maxLength={256} /></Field>
      </form>
    </Modal>
  )
}
