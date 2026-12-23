import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, FolderPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Badge, Button, ConfirmDialog, ErrorBox, Field, Input, Modal, PageHeader, Select } from '../components/ui'
import { api } from '../lib/api'
import { flattenTree, useCategoryTree } from '../lib/catalog'
import type { CategoryNode } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'

type Editing = { node: CategoryNode | null; parentId: number | null }

export default function Categories() {
  const can = useCan()
  const qc = useQueryClient()
  const tree = useCategoryTree()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleting, setDeleting] = useState<CategoryNode | null>(null)

  const del = useMutation({
    mutationFn: (id: number) => api(`/categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Categoría eliminada')
      setDeleting(null)
      qc.invalidateQueries({ queryKey: ['categories'] })
    },
  })

  return (
    <>
      <PageHeader
        title="Categorías"
        actions={can([UI.categorias], 'add') && <Button onClick={() => setEditing({ node: null, parentId: null })}><Plus size={16} /> Nueva categoría</Button>}
      />
      <ErrorBox error={tree.error ?? del.error} />
      <div className="rounded-xl border border-slate-200 bg-surface shadow-card py-1">
        {tree.isPending && <p className="p-4 text-sm text-slate-500">Cargando…</p>}
        {tree.data?.length === 0 && <p className="p-4 text-sm text-slate-500">No hay categorías.</p>}
        {tree.data?.map((n) => (
          <TreeRow key={n.id} node={n} depth={0} onEdit={(node) => setEditing({ node, parentId: node.parent_id })}
            onAddChild={(parent) => setEditing({ node: null, parentId: parent.id })} onDelete={setDeleting} />
        ))}
      </div>

      {editing && <CategoryForm {...editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        message={`¿Eliminar la categoría "${deleting?.name}"?`}
        onCancel={() => { setDeleting(null); del.reset() }}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        busy={del.isPending}
      />
    </>
  )
}

function TreeRow({ node, depth, onEdit, onAddChild, onDelete }: {
  node: CategoryNode
  depth: number
  onEdit: (n: CategoryNode) => void
  onAddChild: (n: CategoryNode) => void
  onDelete: (n: CategoryNode) => void
}) {
  const can = useCan()
  const [open, setOpen] = useState(true)
  const hasChildren = node.children.length > 0
  return (
    <>
      <div className="group flex items-center gap-2 px-3 py-1.5 text-sm [--indent:22px] hover:bg-slate-50 max-sm:gap-1 max-sm:py-0.5 max-sm:pr-1 max-sm:[--indent:12px]" style={{ paddingLeft: `calc(0.75rem + ${depth} * var(--indent))` }}>
        <button
          className={`rounded p-0.5 text-slate-400 ${hasChildren ? 'hover:bg-slate-200' : 'invisible'}`}
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? 'Contraer' : 'Expandir'}
        >
          <ChevronRight size={14} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2">
          <span className={`min-w-0 font-medium break-words ${node.active ? '' : 'text-slate-400 line-through'}`}>{node.name}</span>
          <span className="text-xs whitespace-nowrap text-slate-400">{node.product_count} prod.</span>
          {!node.active && <Badge ok={false}>Inactiva</Badge>}
        </span>
        <div className="ml-auto flex shrink-0 gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 max-sm:gap-0 max-sm:opacity-100 [@media(hover:none)]:opacity-100">
          {can([UI.categorias], 'add') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => onAddChild(node)} title="Agregar subcategoría" aria-label="Agregar subcategoría"><FolderPlus size={15} /></button>}
          {can([UI.categorias], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => onEdit(node)} title="Editar" aria-label="Editar"><Pencil size={15} /></button>}
          {can([UI.categorias], 'delete') && <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => onDelete(node)} title="Eliminar" aria-label="Eliminar"><Trash2 size={15} /></button>}
        </div>
      </div>
      {open && node.children.map((c) => (
        <TreeRow key={c.id} node={c} depth={depth + 1} onEdit={onEdit} onAddChild={onAddChild} onDelete={onDelete} />
      ))}
    </>
  )
}

function CategoryForm({ node, parentId, onClose }: Editing & { onClose: () => void }) {
  const qc = useQueryClient()
  const tree = useCategoryTree()
  const [name, setName] = useState(node?.name ?? '')
  const [description, setDescription] = useState(node?.description ?? '')
  const [parent, setParent] = useState<number | null>(parentId)
  const [active, setActive] = useState(node?.active ?? true)

  const save = useMutation({
    mutationFn: () =>
      api(node ? `/categories/${node.id}` : '/categories', {
        method: node ? 'PUT' : 'POST',
        body: { name, description, parent_id: parent, active },
      }),
    onSuccess: () => {
      toast.success(node ? 'Categoría actualizada' : 'Categoría creada', name)
      qc.invalidateQueries({ queryKey: ['categories'] })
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
      title={node ? 'Editar categoría' : 'Nueva categoría'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="category-form" disabled={save.isPending}>Guardar</Button>
        </>
      }
    >
      <form id="category-form" onSubmit={onSubmit} className="space-y-3">
        <ErrorBox error={save.error} />
        <Field label="Nombre *">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} required maxLength={128} />
        </Field>
        <Field label="Categoría padre">
          <Select value={parent ?? ''} onChange={(e) => setParent(e.target.value ? Number(e.target.value) : null)}>
            <option value="">— Ninguna (raíz) —</option>
            {flattenTree(tree.data ?? [])
              .filter((c) => c.id !== node?.id)
              .map((c) => <option key={c.id} value={c.id}>{'  '.repeat(c.depth)}{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Descripción">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-brand-600" /> Activa
        </label>
      </form>
    </Modal>
  )
}
