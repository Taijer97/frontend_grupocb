import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Badge, Button, ConfirmDialog, ErrorBox, Field, Input, Modal, PageHeader } from '../components/ui'
import UbigeoPicker from '../components/UbigeoPicker'
import { ApiError, api } from '../lib/api'
import type { Supplier, SupplierInput, Ubigeo } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'
import Grid, { Cut } from '../components/Grid'
import { useGrid, type GridCol, type QuickFilter } from '../lib/useGrid'

const empty: SupplierInput = {
  ubigeo_id: null, name: '', idn: '', city: '', address: null, phone: null, phonemobile: null, email: null, web: null, other: null, active: true,
}

const COLUMNS: GridCol<Supplier>[] = [
  { key: 'idn', label: 'RUC / DNI', width: 'w-32', filter: { kind: 'text', param: 'idn', numeric: true }, cell: (s) => <span className="font-mono text-xs">{s.idn}</span> },
  { key: 'name', label: 'Nombre', title: true, filter: { kind: 'text', param: 'name' }, cell: (s) => <span className="font-medium text-slate-800">{s.name}</span> },
  { key: 'city', label: 'Ubicación', filter: { kind: 'text', param: 'city', placeholder: 'Ciudad o distrito…' }, cell: (s) => s.city || s.ubigeo?.label || '—' },
  { key: 'address', label: 'Dirección', hidden: true, filter: { kind: 'text', param: 'address' }, cell: (s) => <Cut text={s.address} /> },
  { key: 'phone', label: 'Teléfono', filter: { kind: 'text', param: 'phone' }, cell: (s) => s.phonemobile || s.phone || '—' },
  { key: 'email', label: 'Correo', hidden: true, filter: { kind: 'text', param: 'email' }, cell: (s) => <Cut text={s.email} /> },
  { key: 'state', label: 'Estado', cell: (s) => <Badge ok={s.active !== false}>{s.active !== false ? 'Activo' : 'Inactivo'}</Badge> },
]
const QUICK: QuickFilter[] = [
  { key: 'active', label: 'Estado', filter: { kind: 'list', param: 'active', options: [{ value: 'true', label: 'Activos' }, { value: 'false', label: 'Inactivos' }], all: 'Todos los estados' } },
]

export default function Suppliers() {
  const can = useCan()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Supplier | null>(null)
  const actions: GridCol<Supplier> = {
    key: 'actions', label: '', action: true,
    cell: (s) => (
      <div className="flex justify-end gap-1">
        {can([UI.proveedores], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(s)} title="Editar" aria-label={`Editar ${s.name}`}><Pencil size={15} /></button>}
        {can([UI.proveedores], 'delete') && <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setDeleting(s)} title="Eliminar" aria-label={`Eliminar ${s.name}`}><Trash2 size={15} /></button>}
      </div>
    ),
  }
  const g = useGrid<Supplier>({ id: 'suppliers', queryKey: ['suppliers'], path: '/suppliers', columns: [...COLUMNS, actions], quick: QUICK, sort: 'name' })
  const del = useMutation({
    mutationFn: (id: number) => api(`/suppliers/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Proveedor eliminado'); setDeleting(null); qc.invalidateQueries({ queryKey: ['suppliers'] }) },
  })

  return (
    <>
      <PageHeader title="Proveedores" actions={can([UI.proveedores], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nuevo proveedor</Button>} />
      <ErrorBox error={del.error} />
      <Grid g={g} label="Proveedores" noun={['proveedor', 'proveedores']} placeholder="Nombre o RUC" empty="Todavía no hay proveedores." />
      {editing && <SupplierForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={deleting !== null} message={`¿Eliminar el proveedor "${deleting?.name}"?`}
        onCancel={() => { setDeleting(null); del.reset() }} onConfirm={() => deleting && del.mutate(deleting.id)} busy={del.isPending} />
    </>
  )
}

function SupplierForm({ item, onClose }: { item: Supplier | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState<SupplierInput>(() => (item ? { ...empty, ...item, active: item.active !== false } : empty))
  const [ubigeo, setUbigeo] = useState<Ubigeo | null>(item?.ubigeo ?? null)
  const set = <K extends keyof SupplierInput>(k: K, v: SupplierInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const save = useMutation({
    mutationFn: () => api(item ? `/suppliers/${item.id}` : '/suppliers', { method: item ? 'PUT' : 'POST', body: form }),
    onSuccess: () => { toast.success(item ? 'Proveedor actualizado' : 'Proveedor creado'); qc.invalidateQueries({ queryKey: ['suppliers'] }); onClose() },
  })
  const err = (f: string) => (save.error instanceof ApiError ? save.error.errors?.find((e) => e.field === f)?.message : undefined)
  const opt = (v: string) => (v.trim() ? v : null)

  return (
    <Modal wide open title={item ? 'Editar proveedor' : 'Nuevo proveedor'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="supplier-form" disabled={save.isPending}>Guardar</Button></>}>
      <form id="supplier-form" className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <Field label="RUC / DNI *" error={err('idn')}>
          <Input value={form.idn} onChange={(e) => set('idn', e.target.value.replace(/\D/g, ''))} required maxLength={11} inputMode="numeric" />
        </Field>
        <Field label="Razón social / nombre *" error={err('name')}>
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} required maxLength={45} />
        </Field>
        <Field label="Ubigeo (distrito) *" className="sm:col-span-2" error={err('ubigeo_id')}>
          <UbigeoPicker value={ubigeo} onChange={(u) => { setUbigeo(u); set('ubigeo_id', u?.id ?? null) }} />
        </Field>
        <Field label="Ciudad"><Input value={form.city} onChange={(e) => set('city', e.target.value)} maxLength={32} /></Field>
        <Field label="Dirección"><Input value={form.address ?? ''} onChange={(e) => set('address', opt(e.target.value))} maxLength={256} /></Field>
        <Field label="Teléfono"><Input value={form.phone ?? ''} onChange={(e) => set('phone', opt(e.target.value))} maxLength={16} /></Field>
        <Field label="Celular"><Input value={form.phonemobile ?? ''} onChange={(e) => set('phonemobile', opt(e.target.value))} maxLength={16} /></Field>
        <Field label="Email"><Input type="email" value={form.email ?? ''} onChange={(e) => set('email', opt(e.target.value))} maxLength={128} /></Field>
        <Field label="Web"><Input value={form.web ?? ''} onChange={(e) => set('web', opt(e.target.value))} maxLength={256} /></Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} className="accent-brand-600" /> Activo
        </label>
      </form>
    </Modal>
  )
}
