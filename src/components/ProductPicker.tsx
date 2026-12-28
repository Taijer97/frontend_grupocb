import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Input, useDebounced } from './ui'
import { api } from '../lib/api'
import type { ApiList, Product } from '../lib/types'

/** `inStockAt`: solo productos con stock en esa ubicación (sin conceptos como DEUDA u OTROS), mostrando cuánto hay. */
export default function ProductPicker({ onPick, inStockAt }: { onPick: (p: Product) => void; inStockAt?: number }) {
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const results = useQuery({
    queryKey: ['product-search', q, inStockAt ?? null],
    queryFn: () => api<ApiList<Product>>('/products', { query: { q, take: 15, active: true, in_stock_at: inStockAt } }).then((r) => r.data),
    enabled: q.length >= 2,
  })
  return (
    <div className="relative max-w-xl">
      <Input placeholder="Buscar producto (nombre, código o modelo)…" value={text} onChange={(e) => setText(e.target.value)} />
      {q.length >= 2 && text && results.data && (
        <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-y-auto pop-in rounded-lg border border-slate-200 bg-surface shadow-lg">
          {results.data.filter((p) => p.type !== 'S').map((p) => (
            <li key={p.id}>
              <button type="button" className="w-full px-3 py-2.5 text-left text-sm hover:bg-brand-50 sm:py-1.5" onClick={() => { onPick(p); setText('') }}>
                <span className="font-mono text-xs text-slate-500">{p.code}</span> {p.name}
                {p.tracking_type === 'UNIT' && <span className="ml-1 text-[0.625rem] uppercase text-amber-600">con serie</span>}
                {inStockAt !== undefined && (p.stock ?? 0) > 0 && <span className="float-right text-xs text-slate-500 tabular-nums">Stock: {p.stock}</span>}
              </button>
            </li>
          ))}
          {results.data.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">{inStockAt !== undefined ? 'Sin resultados con stock en esta tienda' : 'Sin resultados'}</li>}
        </ul>
      )}
    </div>
  )
}
