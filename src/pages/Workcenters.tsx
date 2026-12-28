import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Search, Trash2, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import UbigeoPicker from '../components/UbigeoPicker'
import { Button, ConfirmDialog, countActive, EmptyRow, ErrorBox, Field, Input, Modal, MoreFilters, PageHeader, Pager, Select, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { useAgreements } from '../lib/catalog'
import type { ApiList, Ubigeo, Workcenter } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'

const PAGE_SIZE = 50

export default function Workcenters() {
  const can = useCan()
  const qc = useQueryClient()
  const agreements = useAgreements()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [agreementId, setAgreementId] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Workcenter | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Workcenter | null>(null)
  const list = useQuery({
    queryKey: ['workcenters', { q, agreementId, page }],
    queryFn: () => api<ApiList<Workcenter>>('/workcenters', { query: { q, agreement_id: agreementId, page, take: PAGE_SIZE } }),
    placeholderData: keepPreviousData,
  })
  const del = useMutation({
    mutationFn: (id: number) => api(`/workcenters/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Institución eliminada'); setDeleting(null); qc.invalidateQueries({ queryKey: ['workcenters'] }) },
  })

  return (
    <>
      <PageHeader title="Instituciones educativas" subtitle="Centros de trabajo de los docentes, cada uno dentro de un convenio."
        actions={can([UI.instituciones], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nueva institución</Button>} />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative w-full max-w-md">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="Buscar por nombre, dirección o referencia…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
        </div>
        <MoreFilters active={countActive(agreementId)}>
          <Select className="w-auto" value={agreementId} onChange={(e) => { setAgreementId(e.target.value); setPage(1) }} aria-label="Convenio">
            <option value="">Todos los convenios</option>
            {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname} — {a.name}</option>)}
          </Select>
        </MoreFilters>
      </div>
      <ErrorBox error={list.error ?? del.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Convenio</th><th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Distrito</th>
              <th className="px-3 py-2">Dirección</th><th className="px-3 py-2">Referencia</th><th className="px-3 py-2 text-right">Docentes</th><th className="w-20" />
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.isPending && <SkeletonRows cols={7} />}
            {list.data?.data.map((w) => (
              <tr key={w.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 text-xs font-medium text-slate-600">{w.agreement}</td>
                <td className="px-3 py-2 font-medium">{w.name}</td>
                <td className="px-3 py-2 text-slate-600" title={w.ubigeo?.label}>{w.ubigeo?.district ?? '—'}</td>
                <td className="max-w-64 truncate px-3 py-2 text-slate-600" title={w.address ?? ''}>{w.address || '—'}</td>
                <td className="max-w-48 truncate px-3 py-2 text-slate-600" title={w.reference ?? ''}>{w.reference || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {w.teachers > 0 && !can([UI.docentes]) ? w.teachers : w.teachers > 0
                    ? <Link to={`/bd/docentes?institucion=${w.id}`} className="inline-flex items-center gap-1 text-brand-700 hover:underline"><Users size={13} /> {w.teachers}</Link>
                    : '—'}
                </td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    {can([UI.instituciones], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(w)} title="Editar"><Pencil size={15} /></button>}
                    {w.teachers === 0 && can([UI.instituciones], 'delete') && <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setDeleting(w)} title="Eliminar"><Trash2 size={15} /></button>}
                  </div>
                </td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={7}>Sin resultados.</EmptyRow>}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['institución', 'instituciones']} />
      </div>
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
