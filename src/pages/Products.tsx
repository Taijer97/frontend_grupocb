import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Badge, Button, ConfirmDialog, ErrorBox, Field, Input, Modal, PageHeader, Select } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { flattenTree, useCategoryTree, useManufacturers } from '../lib/catalog'
import type { Product, ProductInput } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'
import Grid, { Cut } from '../components/Grid'
import { useGrid, type GridCol } from '../lib/useGrid'

const emptyProduct: ProductInput = {
  category_id: null, manufacturer_id: null, type: 'G', tracking_type: 'NONE', code: '', ean13: '', upc: '',
  unspsc: null, name: '', name2: '', model: '', description: '', active: true,
}

const COLUMNS: GridCol<Product>[] = [
  { key: 'code', label: 'Código', filter: { kind: 'text', param: 'code' }, cell: (p) => <span className="font-mono text-xs">{p.code}</span> },
  { key: 'name', label: 'Nombre', title: true, filter: { kind: 'text', param: 'name' }, cell: (p) => <span className="font-medium text-slate-800">{p.name}</span> },
  { key: 'model', label: 'Modelo', filter: { kind: 'text', param: 'model' }, cell: (p) => <Cut text={p.model} max="sm:max-w-40" /> },
  { key: 'category', label: 'Categoría', cell: (p) => p.category_name ?? '—' },
  { key: 'manufacturer', label: 'Fabricante', cell: (p) => p.manufacturer_name ?? '—' },
  {
    key: 'tracking', label: 'Control', filter: { kind: 'list', param: 'tracking_type', options: [{ value: 'UNIT', label: 'Por unidad (con serie)' }, { value: 'NONE', label: 'Por cantidad' }] },
    cell: (p) => <span className="text-xs text-slate-600">{p.tracking_type === 'UNIT' ? 'Por unidad' : '—'}</span>,
  },
  {
    key: 'state', label: 'Estado', filter: { kind: 'list', param: 'active', options: [{ value: 'true', label: 'Activos' }, { value: 'false', label: 'Inactivos' }] },
    cell: (p) => <Badge ok={p.active}>{p.active ? 'Activo' : 'Inactivo'}</Badge>,
  },
]

export default function Products() {
  const can = useCan()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const tree = useCategoryTree()
  const manufacturers = useManufacturers()
  const actions: GridCol<Product> = {
    key: 'actions', label: '', action: true,
    cell: (p) => (
      <div className="flex justify-end gap-1">
        {can([UI.productos], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(p)} title="Editar" aria-label={`Editar ${p.name}`}><Pencil size={15} /></button>}
        {can([UI.productos], 'delete') && <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setDeleting(p)} title="Eliminar" aria-label={`Eliminar ${p.name}`}><Trash2 size={15} /></button>}
      </div>
    ),
  }
  const g = useGrid<Product>({
    id: 'products', queryKey: ['products'], path: '/products', columns: [...COLUMNS, actions], sort: 'name',
    quick: [
      { key: 'category_id', label: 'Categoría', filter: { kind: 'list', param: 'category_id', options: flattenTree(tree.data ?? []).map((c) => ({ value: String(c.id), label: `${'\u00a0\u00a0'.repeat(c.depth)}${c.name}` })), all: 'Todas las categorías' } },
      { key: 'manufacturer_id', label: 'Fabricante', filter: { kind: 'list', param: 'manufacturer_id', options: (manufacturers.data ?? []).map((m) => ({ value: String(m.id), label: m.name })), all: 'Todos los fabricantes' } },
    ],
  })

  const del = useMutation({
    mutationFn: (id: number) => api(`/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Producto eliminado')
      setDeleting(null)
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['categories', 'tree'] })
    },
  })

  return (
    <>
      <PageHeader title="Productos" actions={can([UI.productos], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nuevo producto</Button>} />
      <Grid g={g} label="Productos" noun={['producto', 'productos']} placeholder="Nombre, código o modelo" empty="Todavía no hay productos." />

      {editing && <ProductForm product={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}

      <ConfirmDialog
        open={deleting !== null}
        message={`¿Enviar "${deleting?.name}" a la papelera?`}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting.id)}
        busy={del.isPending}
      />
    </>
  )
}

function ProductForm({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const qc = useQueryClient()
  const tree = useCategoryTree()
  const manufacturers = useManufacturers()
  const [form, setForm] = useState<ProductInput>(() =>
    product
      ? { ...emptyProduct, ...product, type: product.type ?? 'G', model: product.model ?? '' }
      : emptyProduct,
  )
  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setForm((f) => ({ ...f, [k]: v }))

  const save = useMutation({
    mutationFn: () =>
      api(product ? `/products/${product.id}` : '/products', { method: product ? 'PUT' : 'POST', body: form }),
    onSuccess: () => {
      toast.success(product ? 'Producto actualizado' : 'Producto creado', form.name)
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['categories', 'tree'] })
      qc.invalidateQueries({ queryKey: ['count'] })
      onClose()
    },
  })
  const fieldError = (name: string) =>
    save.error instanceof ApiError ? save.error.errors?.find((e) => e.field === name)?.message : undefined

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    save.mutate()
  }

  return (
    <Modal
      wide
      open
      title={product ? `Editar producto ${product.code}` : 'Nuevo producto'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="product-form" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar'}</Button>
        </>
      }
    >
      <form id="product-form" onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <Field label="Código *" error={fieldError('code')}>
          <Input value={form.code} onChange={(e) => set('code', e.target.value)} required maxLength={32} />
        </Field>
        <Field label="Código de barras (EAN-13)" error={fieldError('ean13')}>
          <Input value={form.ean13} onChange={(e) => set('ean13', e.target.value)} maxLength={13} />
        </Field>
        <Field label="Nombre *" className="sm:col-span-2" error={fieldError('name')}>
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} required maxLength={128} />
        </Field>
        <Field label="Nombre largo" className="sm:col-span-2">
          <Input value={form.name2} onChange={(e) => set('name2', e.target.value)} maxLength={128} />
        </Field>
        <Field label="Categoría *" error={fieldError('category_id')}>
          <Select required value={form.category_id ?? ''} onChange={(e) => set('category_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">— Elegir —</option>
            {flattenTree(tree.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>{'  '.repeat(c.depth)}{c.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Fabricante *" error={fieldError('manufacturer_id')}>
          <Select required value={form.manufacturer_id ?? ''} onChange={(e) => set('manufacturer_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">— Elegir —</option>
            {manufacturers.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        <Field label="Modelo">
          <Input value={form.model} onChange={(e) => set('model', e.target.value)} maxLength={64} />
        </Field>
        <Field label="Tipo">
          <Select value={form.type} onChange={(e) => set('type', e.target.value as ProductInput['type'])}>
            <option value="G">Bien</option>
            <option value="S">Servicio</option>
          </Select>
        </Field>
        <Field label="Control de unidades">
          <Select value={form.tracking_type} onChange={(e) => set('tracking_type', e.target.value as ProductInput['tracking_type'])}>
            <option value="NONE">Sin seguimiento</option>
            <option value="UNIT">Por unidad (series / IMEI)</option>
          </Select>
        </Field>
        <Field label="UNSPSC" error={fieldError('unspsc')}>
          <Input value={form.unspsc ?? ''} onChange={(e) => set('unspsc', e.target.value || null)} maxLength={8} />
        </Field>
        <Field label="Descripción" className="sm:col-span-2">
          <textarea
            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            rows={3}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} className="accent-brand-600" />
          Activo
        </label>
      </form>
    </Modal>
  )
}
