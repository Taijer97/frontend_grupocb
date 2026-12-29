import { useQuery } from '@tanstack/react-query'
import { Barcode, History } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, ErrorBox, Input, Modal, PageHeader, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { useLocations } from '../lib/catalog'
import { money } from '../lib/format'
import type { ApiList, ApiResponse, Product, StockRow, StockUnit } from '../lib/types'
import { ProductFlowModal, UnitsTable } from './StockMonitor'
import Grid from '../components/Grid'
import { useGrid, type GridCol } from '../lib/useGrid'

const COLUMNS: GridCol<StockRow>[] = [
  { key: 'location', label: 'Ubicación', cell: (s) => s.location_name },
  { key: 'code', label: 'Código', filter: { kind: 'text', param: 'code' }, cell: (s) => <span className="font-mono text-xs">{s.product_code}</span> },
  {
    key: 'product', label: 'Producto', title: true, filter: { kind: 'text', param: 'product' },
    cell: (s) => (
      <>
        <span className="font-medium text-slate-800">{s.product_name}</span>{s.tracking_type === 'UNIT' && <span className="ml-1 text-[0.625rem] uppercase text-amber-600">con serie</span>}
        {!!s.serials?.length && (
          <div className="mt-1 flex flex-wrap gap-1">
            {s.serials.slice(0, 4).map((v) => <span key={v} className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[0.6875rem] text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">{v}</span>)}
            {s.serials.length > 4 && <span className="text-[0.6875rem] text-slate-500">+{s.serials.length - 4} más</span>}
          </div>
        )}
      </>
    ),
  },
  { key: 'quantity', label: 'Cantidad', align: 'right', filter: { kind: 'range', min: 'quantity_min', max: 'quantity_max', integer: true }, cell: (s) => <span className={`font-medium ${s.quantity <= 0 ? 'text-slate-400' : ''}`}>{s.quantity}</span> },
  { key: 'cost', label: 'Último costo', align: 'right', filter: { kind: 'range', min: 'cost_min', max: 'cost_max' }, cell: (s) => money(s.cost) },
  { key: 'price', label: 'Precio', align: 'right', hidden: true, filter: { kind: 'range', min: 'price_min', max: 'price_max' }, cell: (s) => money(s.price) },
]

export default function StockPage() {
  const locations = useLocations()
  const places = (locations.data ?? []).map((l) => ({ value: String(l.id), label: l.name }))
  const [serialInput, setSerialInput] = useState('')
  const serialQ = useDebounced(serialInput.trim())
  const serial = serialQ.length >= 3 ? serialQ : ''
  const [params, setParams] = useSearchParams()
  const viewing = Number(params.get('ver')) || null
  const [flowOf, setFlowOf] = useState<number | null>(null)
  const viewingAt = Number(params.get('en')) || null
  const open = (id: number, loc: number) => setParams((p) => { p.set('ver', String(id)); p.set('en', String(loc)); return p })
  const close = () => setParams((p) => { p.delete('ver'); p.delete('en'); return p })
  const g = useGrid<StockRow>({
    id: 'stock', queryKey: ['stock'], path: '/stock', columns: COLUMNS, extra: { serial }, initial: { location_id: params.get('ubicacion') ?? '' },
    quick: [
      { key: 'place', label: 'Ubicación', filter: { kind: 'list', param: 'location_id', options: places, all: 'Todas las ubicaciones' } },
      { key: 'available', label: 'Existencias', filter: { kind: 'list', param: 'only_available', options: [{ value: 'false', label: 'También sin existencias' }], all: 'Con existencias' } },
    ],
  })

  return (
    <>
      <PageHeader title="Stock" />
      <Grid g={g} label="Stock" noun={['registro', 'registros']} placeholder="Producto, código o modelo" onOpen={(s) => open(s.product_id, s.location_id)} openHint="Ver detalle del producto"
        empty={serial ? `Ninguna unidad en existencia con la serie o IMEI «${serial}».` : 'Sin existencias.'}
        tools={(
          <div className="relative w-full sm:w-48">
            <Barcode size={16} className="absolute top-2.5 left-3 text-slate-400" />
            <Input className="pl-9 font-mono" placeholder="Serie o IMEI…" aria-label="Buscar por serie o IMEI" value={serialInput} inputMode="search" onChange={(e) => setSerialInput(e.target.value)} />
            {serialInput && <button type="button" onClick={() => setSerialInput('')} aria-label="Limpiar serie"
              className="absolute top-2 right-2.5 rounded px-1 text-slate-400 hover:text-slate-600">✕</button>}
          </div>
        )} />
      {viewing && !flowOf && <ProductStockModal productId={viewing} locationId={viewingAt} onClose={close} onFlow={() => setFlowOf(viewing)} />}
      {flowOf && <ProductFlowModal productId={flowOf} onClose={() => setFlowOf(null)} />}
    </>
  )
}

/**
 * Ficha del producto con lo que hay en stock ahora en la ubicación de la fila (sin el historial):
 * cantidad, costo y precio, y sus series si las controla. «Ver movimientos» abre el historial completo.
 */
function ProductStockModal({ productId, locationId, onClose, onFlow }: { productId: number; locationId: number | null; onClose: () => void; onFlow: () => void }) {
  const product = useQuery({
    queryKey: ['product', productId],
    queryFn: () => api<ApiResponse<Product>>(`/products/${productId}`).then((r) => r.data),
  })
  const stock = useQuery({
    queryKey: ['stock', { productId, locationId }],
    queryFn: () => api<ApiList<StockRow>>('/stock', { query: { product_id: productId, location_id: locationId ?? undefined, only_available: true, take: 500 } }),
  })
  const p = product.data
  const rows = stock.data?.data ?? []
  const total = rows.reduce((t, r) => t + r.quantity, 0)
  const byUnit = p?.tracking_type === 'UNIT'
  const units = useQuery({
    queryKey: ['stock-units', productId, locationId], enabled: byUnit,
    queryFn: () => api<StockUnit[]>(`/stock-monitor/products/${productId}/units`, { query: { location_id: locationId ?? undefined } }),
  })

  return (
    <Modal wide="xl" open title={p?.name ?? 'Producto'} onClose={onClose}
      footer={<Button variant="secondary" onClick={onFlow}><History size={15} /> Ver movimientos</Button>}>
      <ErrorBox error={product.error ?? stock.error} />
      {p && (
        <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-sm sm:grid-cols-4">
          <Info label="Código" value={<span className="font-mono">{p.code}</span>} />
          <Info label="Modelo" value={p.model || '—'} />
          <Info label="Categoría" value={p.category_name || '—'} />
          <Info label="Fabricante" value={p.manufacturer_name || '—'} />
          <Info label="Control" value={byUnit ? <span className="inline-flex items-center gap-1"><Barcode size={14} /> Por serie</span> : 'Por cantidad'} />
          <Info label={locationId && rows[0] ? `En stock en ${rows[0].location_name}` : 'En stock'} value={<span className="font-semibold tabular-nums">{stock.data ? total : '…'}</span>} />
          {p.ean13 && <Info label="EAN-13" value={<span className="font-mono">{p.ean13}</span>} />}
          {p.description && <div className="col-span-2 sm:col-span-4"><Info label="Descripción" value={p.description} /></div>}
        </dl>
      )}

      <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">Stock actual</h3>
      <div className="mb-4 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Ubicación</th><th className="px-3 py-2 text-right">Cantidad</th>
              <th className="px-3 py-2 text-right">Último costo</th><th className="px-3 py-2 text-right">Precio</th></tr>
          </thead>
          <tbody>
            {stock.isPending && <tr><td colSpan={4} className="px-3 py-4 text-center text-slate-500">Cargando…</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="px-3 py-1.5">{r.location_name}</td>
                <td className={`px-3 py-1.5 text-right font-medium tabular-nums ${r.quantity < 0 ? 'text-red-600' : ''}`}>{r.quantity}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{money(r.cost)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{money(r.price)}</td>
              </tr>
            ))}
            {stock.data && rows.length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-slate-500">Sin existencias en este momento.</td></tr>}
          </tbody>
          {rows.length > 1 && (
            <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold">
              <tr><td className="px-3 py-1.5">Total</td><td className="px-3 py-1.5 text-right tabular-nums">{total}</td><td colSpan={2} /></tr>
            </tfoot>
          )}
        </table>
      </div>

      {byUnit && (
        <>
          <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Series en existencia {units.data ? `(${units.data.length})` : ''}
          </h3>
          <UnitsTable units={units.data} loading={units.isPending} error={units.error} />
        </>
      )}
    </Modal>
  )
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.6875rem] text-slate-500">{label}</dt>
      <dd className="truncate text-slate-800">{value}</dd>
    </div>
  )
}
