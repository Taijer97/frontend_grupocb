import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boxes, Pencil, Plus, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import type { ApiList, WarehouseAdmin } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'

export default function Warehouses() {
  const can = useCan()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [editing, setEditing] = useState<WarehouseAdmin | 'new' | null>(null)
  const list = useQuery({
    queryKey: ['warehouses-admin', q],
    queryFn: () => api<ApiList<WarehouseAdmin>>('/locations/warehouses', { query: { q } }).then((r) => r.data),
  })

  return (
    <>
      <PageHeader title="Almacenes" subtitle="Ubicaciones donde ingresan las compras y desde donde se traslada a las tiendas."
        actions={can([UI.stockAlmacenes, UI.almacenesAdmin], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nuevo almacén</Button>} />
      <div className="relative mb-3 max-w-md">
        <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
        <Input className="pl-9" placeholder="Buscar almacén…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="w-14 px-3 py-2">Id</th><th className="px-3 py-2">Nombre</th>
              <th className="px-3 py-2 text-right">Productos</th><th className="px-3 py-2 text-right">Unidades</th>
              <th className="px-3 py-2">Estado</th><th className="w-40" />
            </tr>
          </thead>
          <tbody>
            {list.isPending && <SkeletonRows cols={6} rows={4} />}
            {list.data?.map((w) => (
              <tr key={w.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono text-xs text-slate-500">W{w.id}</td>
                <td className="px-3 py-2 font-medium">{w.name}</td>
                <td className="px-3 py-2 text-right tabular-nums">{w.products || '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{w.units || '—'}</td>
                <td className="px-3 py-2"><Badge ok={w.active}>{w.active ? 'Activo' : 'Inactivo'}</Badge></td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    {w.location_id && w.units > 0 && can([UI.stockCompras]) && (
                      <Link to={`/compras/stock?ubicacion=${w.location_id}`} className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-brand-700 hover:bg-brand-50">
                        <Boxes size={14} /> Existencias
                      </Link>
                    )}
                    {can([UI.stockAlmacenes, UI.almacenesAdmin], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(w)} title="Editar"><Pencil size={15} /></button>}
                  </div>
                </td>
              </tr>
            ))}
            {list.data?.length === 0 && <EmptyRow cols={6}>Sin almacenes.</EmptyRow>}
          </tbody>
        </table>
      </div>
      {editing && <WarehouseForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function WarehouseForm({ item, onClose }: { item: WarehouseAdmin | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState(item?.name ?? '')
  const [active, setActive] = useState(item?.active ?? true)
  const save = useMutation({
    mutationFn: () => api(item ? `/locations/warehouses/${item.id}` : '/locations/warehouses', { method: item ? 'PUT' : 'POST', body: { name, active } }),
    onSuccess: () => {
      toast.success(item ? 'Almacén actualizado' : 'Almacén creado')
      qc.invalidateQueries({ queryKey: ['warehouses-admin'] })
      qc.invalidateQueries({ queryKey: ['locations'] })
      onClose()
    },
  })
  return (
    <Modal open title={item ? 'Editar almacén' : 'Nuevo almacén'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="warehouse-form" disabled={save.isPending}>Guardar</Button></>}>
      <form id="warehouse-form" className="grid gap-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
        <ErrorBox error={save.error} />
        <Field label="Nombre *"><Input value={name} onChange={(e) => setName(e.target.value.toUpperCase())} required minLength={2} maxLength={64} autoFocus /></Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-brand-600" /> Activo
        </label>
        {item && item.units > 0 && active && (
          <p className="text-xs text-slate-500">Tiene {item.units} unidades en existencia: para desactivarlo primero trasládalas a otra ubicación.</p>
        )}
      </form>
    </Modal>
  )
}
