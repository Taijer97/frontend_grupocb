import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Badge, Button, ConfirmDialog, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { useManufacturers } from '../lib/catalog'
import type { Manufacturer } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'

export default function Manufacturers() {
  const can = useCan()
  const qc = useQueryClient()
  const list = useManufacturers()
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState<Manufacturer | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Manufacturer | null>(null)

  const del = useMutation({
    mutationFn: (id: number) => api(`/manufacturers/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Fabricante eliminado')
      setDeleting(null)
      qc.invalidateQueries({ queryKey: ['manufacturers'] })
    },
  })

  const rows = (list.data ?? []).filter((m) => m.name.toLowerCase().includes(filter.toLowerCase()))

  return (
    <>
      <PageHeader title="Fabricantes" actions={can([UI.fabricantes], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nuevo fabricante</Button>} />
      <Input className="mb-3 max-w-sm" placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <ErrorBox error={list.error ?? del.error} />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Estado</th><th className="w-20" /></tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-medium">{m.name}</td>
                <td className="px-3 py-2"><Badge ok={m.active}>{m.active ? 'Activo' : 'Inactivo'}</Badge></td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    {can([UI.fabricantes], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(m)} title="Editar"><Pencil size={15} /></button>}
                    {can([UI.fabricantes], 'delete') && <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setDeleting(m)} title="Eliminar"><Trash2 size={15} /></button>}
                  </div>
                </td>
              </tr>
            ))}
            {list.data && rows.length === 0 && (
              <EmptyRow cols={3}>Sin resultados.</EmptyRow>
            )}
          </tbody>
        </table>
      </div>

      {editing && <ManufacturerForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        message={`¿Eliminar el fabricante "${deleting?.name}"?`}
        onCancel={() => { setDeleting(null); del.reset() }}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        busy={del.isPending}
      />
    </>
  )
}

function ManufacturerForm({ item, onClose }: { item: Manufacturer | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState(item?.name ?? '')
  const [active, setActive] = useState(item?.active ?? true)
  const save = useMutation({
    mutationFn: () => api(item ? `/manufacturers/${item.id}` : '/manufacturers', { method: item ? 'PUT' : 'POST', body: { name, active } }),
    onSuccess: () => {
      toast.success(item ? 'Fabricante actualizado' : 'Fabricante creado', name)
      qc.invalidateQueries({ queryKey: ['manufacturers'] })
      onClose()
    },
  })
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    save.mutate()
  }
  return (
    <Modal
      open
      title={item ? 'Editar fabricante' : 'Nuevo fabricante'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="manufacturer-form" disabled={save.isPending}>Guardar</Button>
        </>
      }
    >
      <form id="manufacturer-form" onSubmit={onSubmit} className="space-y-3">
        <ErrorBox error={save.error} />
        <Field label="Nombre *">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} required maxLength={64} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-brand-600" /> Activo
        </label>
      </form>
    </Modal>
  )
}
