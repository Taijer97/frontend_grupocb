import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Badge, Button, ConfirmDialog, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Pager, useDebounced } from '../components/ui'
import UbigeoPicker from '../components/UbigeoPicker'
import { ApiError, api } from '../lib/api'
import type { ApiList, Supplier, SupplierInput, Ubigeo } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'

const PAGE_SIZE = 25
const empty: SupplierInput = {
  ubigeo_id: null, name: '', idn: '', city: '', address: null, phone: null, phonemobile: null, email: null, web: null, other: null, active: true,
}

export default function Suppliers() {
  const can = useCan()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Supplier | null>(null)

  const list = useQuery({
    queryKey: ['suppliers', { q, page }],
    queryFn: () => api<ApiList<Supplier>>('/suppliers', { query: { q, page, take: PAGE_SIZE } }),
    placeholderData: keepPreviousData,
  })
  const del = useMutation({
    mutationFn: (id: number) => api(`/suppliers/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Proveedor eliminado'); setDeleting(null); qc.invalidateQueries({ queryKey: ['suppliers'] }) },
  })

  return (
    <>
      <PageHeader title="Proveedores" actions={can([UI.proveedores], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nuevo proveedor</Button>} />
      <div className="relative mb-3 max-w-md">
        <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
        <Input className="pl-9" placeholder="Buscar por nombre o RUC…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
      </div>
      <ErrorBox error={list.error ?? del.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">RUC / DNI</th><th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Ubicación</th>
              <th className="px-3 py-2">Teléfono</th><th className="px-3 py-2">Estado</th><th className="w-20" />
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((s) => (
              <tr key={s.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono text-xs">{s.idn}</td>
                <td className="px-3 py-2 font-medium">{s.name}</td>
                <td className="px-3 py-2 text-slate-600">{s.city || s.ubigeo?.label}</td>
                <td className="px-3 py-2">{s.phonemobile || s.phone || '—'}</td>
                <td className="px-3 py-2"><Badge ok={s.active !== false}>{s.active !== false ? 'Activo' : 'Inactivo'}</Badge></td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    {can([UI.proveedores], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(s)} title="Editar"><Pencil size={15} /></button>}
                    {can([UI.proveedores], 'delete') && <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setDeleting(s)} title="Eliminar"><Trash2 size={15} /></button>}
                  </div>
                </td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={6}>Sin resultados.</EmptyRow>}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['proveedor', 'proveedores']} />
      </div>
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
