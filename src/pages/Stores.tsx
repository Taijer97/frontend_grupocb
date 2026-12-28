import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boxes, Pencil, Plus, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import UbigeoPicker from '../components/UbigeoPicker'
import { Badge, Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import type { ApiList, StoreAdmin, Ubigeo } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'

export default function Stores() {
  const can = useCan()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [editing, setEditing] = useState<StoreAdmin | 'new' | null>(null)
  const list = useQuery({
    queryKey: ['stores-admin', q],
    queryFn: () => api<ApiList<StoreAdmin>>('/locations/stores', { query: { q } }).then((r) => r.data),
  })

  return (
    <>
      <PageHeader title="Tiendas" subtitle="Puntos de venta: desde aquí salen los productos de las ventas y créditos."
        actions={can([UI.stockTiendas, UI.tiendasAdmin], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nueva tienda</Button>} />
      <div className="relative mb-3 max-w-md">
        <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
        <Input className="pl-9" placeholder="Buscar por nombre o ciudad…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="w-14 px-3 py-2">Id</th><th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Ciudad</th>
              <th className="px-3 py-2">Dirección</th><th className="px-3 py-2">Teléfono</th>
              <th className="px-3 py-2 text-right">Productos</th><th className="px-3 py-2 text-right">Unidades</th>
              <th className="px-3 py-2">Estado</th><th className="w-36" />
            </tr>
          </thead>
          <tbody>
            {list.isPending && <SkeletonRows cols={9} rows={6} />}
            {list.data?.map((s) => (
              <tr key={s.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono text-xs text-slate-500">S{s.id}</td>
                <td className="px-3 py-2">
                  <div className="font-medium">{s.name}</div>
                  {s.establishments.length > 0 && (
                    <div className="text-xs text-slate-500">{s.establishments.length} establecimiento{s.establishments.length === 1 ? '' : 's'} SUNAT vinculado{s.establishments.length === 1 ? '' : 's'}</div>
                  )}
                </td>
                <td className="px-3 py-2 text-slate-600">{s.city}</td>
                <td className="max-w-56 truncate px-3 py-2 text-slate-600" title={s.address}>{s.address || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap">{s.phone || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{s.products || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{s.units || '—'}</td>
                <td className="px-3 py-2"><Badge ok={s.active}>{s.active ? 'Activa' : 'Inactiva'}</Badge></td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    {s.location_id && s.units > 0 && can([UI.stockCompras]) && (
                      <Link to={`/compras/stock?ubicacion=${s.location_id}`} className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-brand-700 hover:bg-brand-50">
                        <Boxes size={14} /> Existencias
                      </Link>
                    )}
                    {can([UI.stockTiendas, UI.tiendasAdmin], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(s)} title="Editar"><Pencil size={15} /></button>}
                  </div>
                </td>
              </tr>
            ))}
            {list.data?.length === 0 && <EmptyRow cols={9}>Sin tiendas.</EmptyRow>}
          </tbody>
        </table>
      </div>
      {editing && <StoreForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function StoreForm({ item, onClose }: { item: StoreAdmin | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({
    name: item?.name ?? '', city: item?.city ?? '', address: item?.address ?? '', phone: item?.phone ?? '', active: item?.active ?? true,
  })
  const [ubigeo, setUbigeo] = useState<Ubigeo | null>(item?.ubigeo ?? null)
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const save = useMutation({
    mutationFn: () => {
      if (!ubigeo) throw new Error('Elige el distrito (ubigeo) de la tienda.')
      return api(item ? `/locations/stores/${item.id}` : '/locations/stores', {
        method: item ? 'PUT' : 'POST', body: { ...form, phone: form.phone.trim() || null, ubigeo_id: ubigeo.id },
      })
    },
    onSuccess: () => {
      toast.success(item ? 'Tienda actualizada' : 'Tienda creada')
      for (const key of ['stores-admin', 'stores', 'locations']) qc.invalidateQueries({ queryKey: [key] })
      onClose()
    },
  })
  return (
    <Modal wide open title={item ? 'Editar tienda' : 'Nueva tienda'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="store-form" disabled={save.isPending}>Guardar</Button></>}>
      <form id="store-form" className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <Field label="Nombre *" className="sm:col-span-2">
          <Input value={form.name} onChange={(e) => set('name', e.target.value.toUpperCase())} required minLength={2} maxLength={128} autoFocus />
        </Field>
        <Field label="Ubigeo (distrito) *" className="sm:col-span-2">
          <UbigeoPicker value={ubigeo} onChange={(u) => { setUbigeo(u); if (u && !form.city) set('city', u.district) }} />
        </Field>
        <Field label="Ciudad"><Input value={form.city} onChange={(e) => set('city', e.target.value.toUpperCase())} maxLength={64} placeholder="Por defecto, el distrito" /></Field>
        <Field label="Teléfono"><Input value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={16} /></Field>
        <Field label="Dirección" className="sm:col-span-2"><Input value={form.address} onChange={(e) => set('address', e.target.value)} maxLength={128} /></Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} className="accent-brand-600" /> Activa
        </label>
        {item && item.establishments.length > 0 && (
          <div className="sm:col-span-2">
            <div className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Establecimientos SUNAT vinculados</div>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
              {item.establishments.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                  <span><span className="font-mono text-xs text-slate-500">{e.establishment_number}</span> {e.establishment_name}</span>
                  <span className="truncate text-xs text-slate-500">{e.legal_entity_name}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-slate-500">Se administran desde Emisión (SUNAT).</p>
          </div>
        )}
      </form>
    </Modal>
  )
}
