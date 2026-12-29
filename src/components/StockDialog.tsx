import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button, ErrorBox, Input, Modal, Select } from './ui'
import { api } from '../lib/api'
import type { StockPick } from '../lib/stockPicks'
import type { ApiList, AvailableUnit, Product } from '../lib/types'

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const serial = (u: AvailableUnit) => Object.values(u.identifiers).join(' / ')

/**
 * Todo el stock de una tienda o almacén para elegir varios productos de una vez, con sus series.
 * Lo que ya está en el documento (`lines`; `doc` dice cuál) se descuenta de lo que se puede elegir.
 */
export default function StockDialog({ locationId, place, doc, lines, onAdd, onClose }: {
  locationId: number
  place: string
  doc: 'contrato' | 'movimiento'
  lines: StockPick[]
  onAdd: (picks: StockPick[]) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [category, setCategory] = useState('')
  const [picks, setPicks] = useState<Record<number, StockPick>>({})
  const [open, setOpen] = useState<Record<number, boolean>>({}) // productos con sus series desplegadas

  const products = useQuery({
    queryKey: ['stock', 'dialog', locationId],
    queryFn: () => api<ApiList<Product>>('/products', { query: { active: true, in_stock_at: locationId, take: 200 } }),
  })
  const units = useQuery({
    queryKey: ['units', 'available', locationId, 'all'],
    queryFn: () => api<ApiList<AvailableUnit>>('/inv/units/available', { query: { location_id: locationId } }).then((r) => r.data),
  })
  const usedUnits = new Set(lines.flatMap((l) => l.unitIds))
  const unitsOf = (id: number) => (units.data ?? []).filter((u) => u.product_id === id)
  const inDoc = (id: number) => lines.filter((l) => l.product.id === id).reduce((s, l) => s + (l.quantity || 0), 0)

  const all = (products.data?.data ?? []).filter((p) => p.type !== 'S')
  const categories = [...new Set(all.map((p) => p.category_name).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b))
  const q = plain(text.trim())
  const bySerial = (id: number) => (q.length >= 3 ? unitsOf(id).filter((u) => plain(serial(u)).includes(q)) : [])
  const rows = all.filter((p) => {
    if (category && p.category_name !== category) return false
    if (!q) return true
    const words = plain([p.code, p.name, p.name2, p.model, p.manufacturer_name, p.category_name].filter(Boolean).join(' '))
    return q.split(/\s+/).every((w) => words.includes(w)) || bySerial(p.id).length > 0
  })

  const chosen = Object.values(picks)
  const count = chosen.reduce((s, x) => s + x.quantity, 0)
  const set = (product: Product, quantity: number, unitIds: number[] = []) => setPicks((x) => {
    const n = { ...x }
    if (quantity > 0) n[product.id] = { product, quantity, unitIds }
    else delete n[product.id]
    return n
  })
  const toggle = (p: Product, unit: number) => {
    const ids = picks[p.id]?.unitIds ?? []
    const next = ids.includes(unit) ? ids.filter((x) => x !== unit) : [...ids, unit]
    set(p, next.length, next)
  }

  return (
    <Modal open wide title={`Stock de ${place}`} onClose={onClose}
      footer={<>
        <span className="mr-auto self-center text-sm text-slate-600" aria-live="polite">{count > 0 ? <><b>{count}</b> {count === 1 ? 'unidad elegida' : 'unidades elegidas'}</> : 'Nada elegido'}</span>
        <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="button" disabled={count === 0} onClick={() => onAdd(chosen)}><Plus size={15} /> Agregar</Button>
      </>}>
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="min-w-0 flex-1 basis-56"><Input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Buscar por nombre, código, modelo o serie" aria-label="Buscar en el stock" /></div>
        {categories.length > 1 && (
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Categoría" className="sm:!w-52">
            <option value="">Todas las categorías</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </Select>
        )}
      </div>
      <ErrorBox error={products.error ?? units.error} />
      {products.isPending && <div className="h-40 animate-pulse rounded-lg bg-slate-100" />}
      {products.data && (
        <>
          <div className="mb-1 text-xs text-slate-500">{rows.length === 1 ? '1 producto' : `${rows.length} productos`} con stock{products.data.total > products.data.data.length && `, de los primeros ${products.data.data.length}`}</div>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 sm:max-h-[52dvh] sm:overflow-y-auto">
            {rows.map((p) => {
              const isUnit = p.tracking_type === 'UNIT'
              const pick = picks[p.id]
              const already = inDoc(p.id)
              const own = isUnit ? unitsOf(p.id) : []
              const left = isUnit ? own.filter((u) => !usedUnits.has(u.id)).length : (p.stock ?? 0) - already
              const hits = isUnit ? bySerial(p.id) : []
              const expanded = isUnit && (open[p.id] ?? hits.length > 0)
              return (
                <li key={p.id} className={`px-3 py-2.5 text-sm ${pick ? 'bg-brand-50 dark:bg-brand-500/10' : ''}`}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium break-words">{p.name}</div>
                      <div className="text-xs text-slate-500">{[p.code, p.manufacturer_name, p.category_name].filter(Boolean).join(' · ')}</div>
                      <div className="text-xs"><span className="font-medium tabular-nums">Stock: {p.stock}</span>{already > 0 && <span className="text-slate-500"> · {already} ya en el {doc}</span>}</div>
                    </div>
                    {isUnit ? (
                      <Button type="button" variant="secondary" className="shrink-0 !px-2.5" aria-expanded={expanded} disabled={units.isPending} onClick={() => setOpen((x) => ({ ...x, [p.id]: !expanded }))}>
                        {pick ? `${pick.quantity} elegido${pick.quantity === 1 ? '' : 's'}` : 'Ver series'} <ChevronDown size={15} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
                      </Button>
                    ) : left <= 0 ? <span className="shrink-0 text-xs text-slate-500">Todo en el {doc}</span>
                      : !pick ? <Button type="button" variant="secondary" className="shrink-0 !px-2.5" aria-label={`Elegir ${p.name}`} onClick={() => set(p, 1)}><Plus size={15} /> Elegir</Button> : (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button type="button" variant="secondary" className="!px-2" aria-label={`Quitar uno de ${p.name}`} onClick={() => set(p, pick.quantity - 1)}><Minus size={15} /></Button>
                          <span className="w-8 text-center font-semibold tabular-nums">{pick.quantity}</span>
                          <Button type="button" variant="secondary" className="!px-2" aria-label={`Agregar uno de ${p.name}`} disabled={pick.quantity >= left} onClick={() => set(p, pick.quantity + 1)}><Plus size={15} /></Button>
                        </div>
                      )}
                  </div>
                  {expanded && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {own.map((u) => {
                        const used = usedUnits.has(u.id)
                        const on = pick?.unitIds.includes(u.id) ?? false
                        return (
                          <label key={u.id} title={used ? `Ya está en el ${doc}` : undefined}
                            className={`flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-xs max-sm:py-1.5 ${used ? 'border-slate-200 opacity-50' : 'cursor-pointer'} ${on ? 'border-brand-500 bg-brand-50' : hits.includes(u) ? 'border-amber-500' : 'border-slate-200'}`}>
                            <input type="checkbox" className="accent-brand-600" checked={on || used} disabled={used} onChange={() => toggle(p, u.id)} />
                            <span className="break-all">{serial(u) || `Equipo ${u.id}`}</span>
                          </label>
                        )
                      })}
                      {own.length === 0 && <span className="text-xs text-red-600">No hay equipos de este producto en este lugar.</span>}
                    </div>
                  )}
                </li>
              )
            })}
            {rows.length === 0 && <li className="px-3 py-8 text-center text-sm text-slate-500">{all.length === 0 ? 'Este lugar no tiene productos con stock.' : 'Ningún producto coincide con la búsqueda.'}</li>}
          </ul>
        </>
      )}
    </Modal>
  )
}
