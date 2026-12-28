import { useQuery } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Input, useDebounced } from './ui'
import { api } from '../lib/api'
import { money } from '../lib/format'
import type { ApiList, AvailableUnit, Customer, Product, StockRow } from '../lib/types'

/** Línea de venta (contrato, boleta o factura). */
export interface SaleLine {
  key: number
  product: Product
  quantity: number
  price: string
  description: string
  unitIds: number[]
  issuerId?: number // empresa que emite, cuando el producto salió de almacenes de varias
}

export const cents = (v: string | number) => Math.round(Number(v || 0) * 100)
export const fromCents = (c: number) => (c / 100).toFixed(2)

export const newLine = (key: number, product: Product): SaleLine =>
  ({ key, product, quantity: product.tracking_type === 'UNIT' ? 0 : 1, price: '', description: '', unitIds: [] })

export const linePayload = (l: SaleLine) => ({
  product_id: l.product.id, quantity: l.quantity, price: fromCents(cents(l.price)),
  description: l.description || null, unit_ids: l.unitIds,
})

export function CustomerPicker({ onPick, autoFocus = true, placeholder = 'Buscar socio por nombre, DNI o código modular…' }: {
  onPick: (c: Customer) => void
  autoFocus?: boolean
  placeholder?: string
}) {
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const results = useQuery({
    queryKey: ['customer-search', q],
    queryFn: () => api<ApiList<Customer>>('/customers', { query: { q } }).then((r) => r.data),
    enabled: q.length >= 2,
  })
  return (
    <div className="relative max-w-xl">
      <Input autoFocus={autoFocus} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      {q.length >= 2 && text && results.data && (
        <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-y-auto pop-in rounded-lg border border-slate-200 bg-surface shadow-lg">
          {results.data.map((c) => (
            <li key={c.id}>
              <button type="button" className="w-full px-3 py-2.5 text-left text-sm hover:bg-brand-50 sm:py-1.5" onClick={() => { onPick(c); setText('') }}>
                {c.name} <span className="text-xs text-slate-500">· DNI {c.dni || '—'} · {c.agreement || 'sin convenio'}</span>
              </button>
            </li>
          ))}
          {results.data.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Sin resultados</li>}
        </ul>
      )}
    </div>
  )
}

export function LineRow({ line, locationId, onChange, onRemove }: {
  line: SaleLine
  locationId: number
  onChange: (patch: Partial<SaleLine>) => void
  onRemove: () => void
}) {
  const isUnit = line.product.tracking_type === 'UNIT'
  const stock = useQuery({
    queryKey: ['stock', 'at', locationId, line.product.id],
    queryFn: () => api<ApiList<StockRow>>('/stock', { query: { location_id: locationId, product_id: line.product.id, only_available: false } })
      .then((r) => r.data[0]?.quantity ?? 0),
    enabled: !!locationId,
  })
  const units = useQuery({
    queryKey: ['units', 'available', locationId, line.product.id],
    queryFn: () => api<ApiList<AvailableUnit>>('/inv/units/available', { query: { product_id: line.product.id, location_id: locationId } }).then((r) => r.data),
    enabled: isUnit && !!locationId,
  })
  const available = stock.data ?? 0
  const concept = line.product.code.startsWith('O-') // conceptos sin existencias (DEUDA, OTROS)
  const over = !isUnit && !concept && line.quantity > available

  function toggle(id: number) {
    const ids = line.unitIds.includes(id) ? line.unitIds.filter((x) => x !== id) : [...line.unitIds, id]
    onChange({ unitIds: ids, quantity: ids.length })
  }

  return (
    <tr className="border-t border-slate-100 align-top">
      <td className="rt-title min-w-56 px-3 py-2">
        <div className="text-xs text-slate-500">{line.product.code}</div>
        <Input className="mt-0.5" value={line.description} placeholder={line.product.name2 || line.product.name}
          onChange={(e) => onChange({ description: e.target.value })} title="Descripción en el contrato" />
        {isUnit && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {units.data?.map((u) => (
              <label key={u.id} className={`flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[0.6875rem] max-sm:gap-2 max-sm:px-2.5 max-sm:py-1.5 max-sm:text-xs ${line.unitIds.includes(u.id) ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
                <input type="checkbox" className="accent-brand-600" checked={line.unitIds.includes(u.id)} onChange={() => toggle(u.id)} />
                {Object.values(u.identifiers).join(' / ')}
              </label>
            ))}
            {units.data?.length === 0 && <span className="text-xs text-red-600">No hay equipos de este producto en la tienda.</span>}
          </div>
        )}
      </td>
      <td className="px-3 py-2 text-right tabular-nums max-sm:text-left">{concept ? '—' : stock.isPending ? '…' : available}</td>
      <td className="px-3 py-2">
        {isUnit ? <span className="tabular-nums">{line.quantity} equipo(s)</span> : (
          <>
            <Input type="number" min={1} required value={line.quantity}
              onChange={(e) => onChange({ quantity: Number(e.target.value) })} className={over ? 'border-red-400' : ''} />
            {over && <span className="text-xs text-red-600">Excede el stock</span>}
          </>
        )}
      </td>
      <td className="px-3 py-2">
        <Input type="number" step="0.01" min="0.01" required value={line.price} placeholder="0.00" onChange={(e) => onChange({ price: e.target.value })} />
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums max-sm:text-left">{money(fromCents(cents(line.price) * (line.quantity || 0)))}</td>
      <td className="rt-check px-2 py-2">
        <button type="button" className="rounded p-1 text-red-500 hover:bg-red-50" onClick={onRemove} title="Quitar" aria-label="Quitar producto"><Trash2 size={15} /></button>
      </td>
    </tr>
  )
}
