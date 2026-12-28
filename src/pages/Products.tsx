import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Badge, Button, ConfirmDialog, countActive, EmptyRow, ErrorBox, Field, Input, Modal, MoreFilters, PageHeader, Select, SkeletonRows } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { flattenTree, useCategoryTree, useManufacturers } from '../lib/catalog'
import type { ApiList, Product, ProductInput } from '../lib/types'
import { toast } from '../lib/toast'
import { UI, useCan } from '../lib/permissions'

const PAGE_SIZE = 25

const emptyProduct: ProductInput = {
  category_id: null, manufacturer_id: null, type: 'G', tracking_type: 'NONE', code: '', ean13: '', upc: '',
  unspsc: null, name: '', name2: '', model: '', description: '', active: true,
}

export default function Products() {
  const can = useCan()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [manufacturerId, setManufacturerId] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Product | null>(null)

  useEffect(() => {
    if (search.trim() === q) return // al volver a esta pestaña no cambió: conserva la página
    const t = setTimeout(() => { setQ(search.trim()); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [search, q])

  const tree = useCategoryTree()
  const manufacturers = useManufacturers()

  const list = useQuery({
    queryKey: ['products', { q, categoryId, manufacturerId, page }],
    queryFn: () =>
      api<ApiList<Product>>('/products', {
        query: { q, category_id: categoryId, manufacturer_id: manufacturerId, page, take: PAGE_SIZE },
      }),
    placeholderData: keepPreviousData,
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

  const total = list.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <>
      <PageHeader title="Productos" actions={can([UI.productos], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nuevo producto</Button>} />

      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="Buscar por nombre, código o modelo…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <MoreFilters active={countActive(categoryId, manufacturerId)}>
          <Select className="w-auto" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1) }} aria-label="Categoría">
            <option value="">Todas las categorías</option>
            {flattenTree(tree.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>{'  '.repeat(c.depth)}{c.name}</option>
            ))}
          </Select>
          <Select className="w-auto" value={manufacturerId} onChange={(e) => { setManufacturerId(e.target.value); setPage(1) }} aria-label="Fabricante">
            <option value="">Todos los fabricantes</option>
            {manufacturers.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </MoreFilters>
      </div>

      <ErrorBox error={list.error} />

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Nombre</th>
              <th className="px-3 py-2">Categoría</th>
              <th className="px-3 py-2">Fabricante</th>
              <th className="px-3 py-2">Control</th>
              <th className="px-3 py-2">Estado</th>
              <th className="w-20 px-3 py-2" />
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((p) => (
              <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2 font-mono text-xs">{p.code}</td>
                <td className="px-3 py-2">
                  <div className="font-medium">{p.name}</div>
                  {p.model && <div className="text-xs text-slate-500">{p.model}</div>}
                </td>
                <td className="px-3 py-2">{p.category_name ?? '—'}</td>
                <td className="px-3 py-2">{p.manufacturer_name ?? '—'}</td>
                <td className="px-3 py-2 text-xs text-slate-600">{p.tracking_type === 'UNIT' ? 'Por unidad' : '—'}</td>
                <td className="px-3 py-2"><Badge ok={p.active}>{p.active ? 'Activo' : 'Inactivo'}</Badge></td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    {can([UI.productos], 'edit') && <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(p)} title="Editar"><Pencil size={15} /></button>}
                    {can([UI.productos], 'delete') && <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setDeleting(p)} title="Eliminar"><Trash2 size={15} /></button>}
                  </div>
                </td>
              </tr>
            ))}
            {list.data && list.data.data.length === 0 && (
              <EmptyRow cols={7}>No se encontraron productos.</EmptyRow>
            )}
            {list.isPending && (
              <SkeletonRows cols={7} />
            )}
          </tbody>
        </table>
        <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-sm text-slate-600">
          <span>{total} producto{total === 1 ? '' : 's'}</span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Anterior"><ChevronLeft size={16} /></Button>
            <span>Página {page} de {pages}</span>
            <Button variant="ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Siguiente"><ChevronRight size={16} /></Button>
          </div>
        </div>
      </div>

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
