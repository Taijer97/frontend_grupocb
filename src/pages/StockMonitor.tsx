import { useQuery } from '@tanstack/react-query'
import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, Barcode, RefreshCw, Search, ShoppingBag, Store, Warehouse } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, ErrorBox, Input, Modal, PageHeader, SkeletonRows } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate } from '../lib/format'
import type { FlowMove, MonitorLocation, MonitorOverview, ProductFlow, StockUnit } from '../lib/types'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

function LocHead({ loc }: { loc: MonitorLocation }) {
  const Icon = loc.type === 'W' ? Warehouse : Store
  return (
    <span className="inline-flex flex-col items-center gap-0.5 leading-tight" title={`${loc.type === 'W' ? 'Almacén' : 'Tienda'} ${loc.name}`}>
      <Icon size={13} className={loc.type === 'W' ? 'text-amber-600' : 'text-fuchsia-600'} />
      <span className="line-clamp-2 w-24 text-center normal-case">{loc.name}</span>
    </span>
  )
}

export default function StockMonitor() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [onlyBad, setOnlyBad] = useState(false)
  const [hideEmpty, setHideEmpty] = useState(true)
  const data = useQuery({ queryKey: ['stock-monitor'], queryFn: () => api<MonitorOverview>('/stock-monitor/overview') })
  const viewing = params.get('producto') ? Number(params.get('producto')) : null

  const rows = useMemo(() => {
    const words = search.trim().toUpperCase().split(/\s+/).filter(Boolean)
    return (data.data?.rows ?? []).filter((r) => (!onlyBad || !r.ok) && words.every((w) => r.name.toUpperCase().includes(w) || r.code.toUpperCase().includes(w)))
  }, [data.data, search, onlyBad])
  const cols = useMemo(
    () => (data.data?.locations ?? []).filter((l) => !hideEmpty || rows.some((r) => r.quantities[l.key])),
    [data.data, rows, hideEmpty],
  )
  const bad = data.data?.rows.filter((r) => !r.ok).length ?? 0
  const totals = useMemo(() => {
    const t: Record<string, number> = { input: 0, output: 0, stock: 0 }
    for (const r of rows) {
      t.input += r.input; t.output += r.output; t.stock += r.stock
      for (const [k, v] of Object.entries(r.quantities)) t[k] = (t[k] ?? 0) + v
    }
    return t
  }, [rows])

  return (
    <>
      <PageHeader title="Monitoreo de stock"
        subtitle="Existencias de cada producto en todos los almacenes y tiendas. Una fila en rojo está descuadrada: su inventario no es igual a compras − ventas."
        actions={<Button variant="secondary" onClick={() => data.refetch()} disabled={data.isFetching}><RefreshCw size={15} className={data.isFetching ? 'animate-spin' : ''} /> Actualizar</Button>} />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="Buscar producto…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyBad} onChange={(e) => setOnlyBad(e.target.checked)} className="accent-brand-600" />
          Solo descuadrados {bad > 0 && <span className="rounded-full bg-red-100 px-1.5 text-xs font-semibold text-red-700">{bad}</span>}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} className="accent-brand-600" /> Ocultar ubicaciones vacías
        </label>
        <span className="ml-auto text-sm text-slate-500">{rows.length} productos · {totals.stock} unidades</span>
      </div>
      <ErrorBox error={data.error} />
      <div className="overflow-auto sm:max-h-[calc(100dvh-15rem)] rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="sticky left-0 z-10 w-36 min-w-36 bg-slate-50 px-3 py-2 text-left sm:w-auto sm:min-w-72">Producto</th>
              <th className="px-2 py-2 text-center" title="Unidades compradas"><ArrowUpRight size={13} className="mx-auto text-sky-600" />Compras</th>
              <th className="px-2 py-2 text-center" title="Unidades vendidas"><ArrowDownRight size={13} className="mx-auto text-sky-600" />Ventas</th>
              <th className="px-2 py-2 text-center" title="Suma de todas las ubicaciones">Invent.</th>
              {cols.map((l) => <th key={l.key} aria-label={l.name} className="px-1 py-2 font-medium"><LocHead loc={l} /></th>)}
            </tr>
          </thead>
          <tbody>
            {data.isPending && <SkeletonRows cols={8} rows={10} />}
            {rows.map((r) => (
              <tr key={r.product_id} onClick={() => setParams({ producto: String(r.product_id) })}
                className={cx('cursor-pointer border-t border-slate-100', r.ok ? 'hover:bg-brand-50/60' : 'bg-red-50 text-red-800 hover:bg-red-100')}>
                <td className={cx('px-3 py-1.5 sm:sticky sm:left-0', r.ok ? 'bg-surface' : 'bg-red-50')}>
                  <div className="flex items-center gap-1.5">
                    {r.tracking_type === 'UNIT' && <span title="Control por unidad (serie/IMEI)"><Barcode size={13} className="shrink-0 text-slate-400" /></span>}
                    <span className="line-clamp-2 text-xs sm:line-clamp-1 sm:text-sm" title={r.name}>{r.name}</span>
                  </div>
                </td>
                <td className="px-2 py-1.5 text-center tabular-nums">{r.input || ''}</td>
                <td className="px-2 py-1.5 text-center tabular-nums">{r.output || ''}</td>
                <td className="px-2 py-1.5 text-center font-semibold tabular-nums">{r.stock}</td>
                {cols.map((l) => {
                  const v = r.quantities[l.key]
                  return <td key={l.key} className={cx('px-1 py-1.5 text-center tabular-nums', v < 0 && 'font-semibold text-red-600')}>{v || ''}</td>
                })}
              </tr>
            ))}
            {data.data && rows.length === 0 && <tr><td colSpan={4 + cols.length} className="px-3 py-8 text-center text-slate-500">Sin productos.</td></tr>}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="border-t border-slate-200 bg-slate-50 text-xs font-semibold sm:sticky sm:bottom-0">
              <tr>
                <td className="bg-slate-50 px-3 py-2 sm:sticky sm:left-0">Total</td>
                <td className="px-2 py-2 text-center tabular-nums">{totals.input}</td>
                <td className="px-2 py-2 text-center tabular-nums">{totals.output}</td>
                <td className="px-2 py-2 text-center tabular-nums">{totals.stock}</td>
                {cols.map((l) => <td key={l.key} className="px-1 py-2 text-center tabular-nums">{totals[l.key] || ''}</td>)}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {viewing && <ProductFlowModal productId={viewing} onClose={() => setParams({})} />}
    </>
  )
}

const KIND: Record<FlowMove['kind'], { label: string; cls: string; Icon: typeof ShoppingBag }> = {
  BUY: { label: 'Compra', cls: 'text-cyan-700', Icon: ShoppingBag },
  TRANSFER: { label: 'Traslado', cls: 'text-emerald-700', Icon: ArrowLeftRight },
  SALE: { label: 'Venta', cls: 'text-red-600', Icon: ArrowDownRight },
  OTHER: { label: 'Otro', cls: 'text-slate-500', Icon: ArrowLeftRight },
}

function refLink(m: FlowMove) {
  if (m.kind === 'SALE' && m.credit_id) return { to: `/creditos?ver=${m.credit_id}`, label: `Crédito ${m.credit_id}` }
  if (m.kind === 'SALE' && m.parent_id) return { to: `/creditos/ventas?ver=${m.parent_id}`, label: `Venta ${m.parent_id}` }
  return null
}

export function ProductFlowModal({ productId, onClose }: { productId: number; onClose: () => void }) {
  const [showUnits, setShowUnits] = useState(false)
  const flow = useQuery({ queryKey: ['stock-flow', productId], queryFn: () => api<ProductFlow>(`/stock-monitor/products/${productId}/flow`) })
  const units = useQuery({
    queryKey: ['stock-units', productId], enabled: showUnits,
    queryFn: () => api<StockUnit[]>(`/stock-monitor/products/${productId}/units`),
  })
  const f = flow.data
  const mismatch = f && f.locations.some((l) => (f.totals[l.key] ?? 0) !== (f.stock[l.key] ?? 0))

  return (
    <Modal wide="xl" open title={f ? f.name : 'Recorrido del producto'} onClose={onClose}>
      <ErrorBox error={flow.error} />
      {f && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs">
            {(['BUY', 'TRANSFER', 'SALE'] as const).map((k) => {
              const { label, cls, Icon } = KIND[k]
              return <span key={k} className={cx('inline-flex items-center gap-1 font-medium', cls)}><Icon size={13} /> {label} ({f.rows.filter((m) => m.kind === k).length})</span>
            })}
            <span className="text-slate-500">Cada traslado resta en la ubicación de origen y suma en la de destino.</span>
            {f.tracking_type === 'UNIT' && (
              <Button variant="secondary" className="ml-auto" onClick={() => setShowUnits((v) => !v)}><Barcode size={14} /> {showUnits ? 'Ver movimientos' : 'Ver unidades'}</Button>
            )}
          </div>
          {showUnits ? <UnitsTable units={units.data} loading={units.isPending} error={units.error} /> : (
            <div className="overflow-auto rounded-lg border border-slate-200 sm:max-h-[60vh]">
              <table className="rtable w-full text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-2 py-2 text-left">N°</th><th className="px-2 py-2 text-left">Fecha</th><th className="px-2 py-2 text-left">Tipo</th>
                    {f.locations.map((l) => <th key={l.key} aria-label={l.name} className="px-1 py-2 font-medium"><LocHead loc={l} /></th>)}
                    <th className="min-w-56 px-2 py-2 text-left">Referencia</th>
                  </tr>
                </thead>
                <tbody>
                  {f.rows.map((m, i) => {
                    const { label, cls, Icon } = KIND[m.kind]
                    const link = refLink(m)
                    return (
                      <tr key={m.id} className="border-t border-slate-100">
                        <td className="rt-hide px-2 py-1 text-slate-400 tabular-nums">{i + 1}</td>
                        <td className="px-2 py-1 whitespace-nowrap">{m.date ? fmtDate(m.date) : '—'}</td>
                        <td className={cx('rt-title px-2 py-1 whitespace-nowrap', cls)}><Icon size={12} className="mr-1 inline" />{label}</td>
                        {f.locations.map((l) => (
                          <td key={l.key} className={cx('px-1 py-1 text-center font-semibold tabular-nums', l.key === m.location && cls)}>
                            {l.key === m.location ? (m.quantity > 0 ? `+${m.quantity}` : m.quantity) : ''}
                          </td>
                        ))}
                        <td className="rt-wide max-w-72 px-2 py-1">
                          <span className="line-clamp-1" title={m.reference ?? ''}>{m.reference || '—'}</span>
                          {link && <Link to={link.to} className="text-[0.6875rem] text-brand-700 hover:underline">{link.label}</Link>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="bg-slate-50 font-semibold sm:sticky sm:bottom-0">
                  <tr className="border-t border-slate-200">
                    <td colSpan={3} className="px-2 py-2">Saldo según movimientos</td>
                    {f.locations.map((l) => <td key={l.key} className="px-1 py-2 text-center tabular-nums">{f.totals[l.key] || ''}</td>)}
                    <td />
                  </tr>
                  {mismatch && (
                    <tr className="text-red-700">
                      <td colSpan={3} className="px-2 py-2">Existencia registrada</td>
                      {f.locations.map((l) => <td key={l.key} className="px-1 py-2 text-center tabular-nums">{f.stock[l.key] || ''}</td>)}
                      <td className="px-2 py-2 text-[0.6875rem] font-normal">No coincide con los movimientos.</td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
      {flow.isPending && <p className="py-8 text-center text-sm text-slate-500">Cargando movimientos…</p>}
    </Modal>
  )
}

export function UnitsTable({ units, loading, error }: { units?: StockUnit[]; loading: boolean; error: unknown }) {
  const labels = [...new Set((units ?? []).flatMap((u) => Object.keys(u.identifiers)))]
  return (
    <>
      <ErrorBox error={error} />
      <div className="max-h-[60vh] overflow-auto rounded-lg border border-slate-200">
        <table className="rtable w-full text-sm">
          <thead className="sticky top-0 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Ubicación</th>{labels.map((l) => <th key={l} className="px-3 py-2">{l}</th>)}</tr>
          </thead>
          <tbody>
            {loading && <SkeletonRows cols={2} rows={4} />}
            {units?.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="px-3 py-1.5">{u.location}</td>
                {labels.map((l) => <td key={l} className="px-3 py-1.5 font-mono text-xs">{u.identifiers[l] ?? ''}</td>)}
              </tr>
            ))}
            {units?.length === 0 && <tr><td colSpan={1 + labels.length} className="px-3 py-6 text-center text-slate-500">Sin unidades en existencia.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
