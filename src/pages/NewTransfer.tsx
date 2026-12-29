import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Boxes, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { isoDate } from '../lib/format'
import { useLeaveTab } from '../lib/tabs'
import ProductPicker from '../components/ProductPicker'
import StockDialog from '../components/StockDialog'
import RegisterProgress from '../components/RegisterProgress'
import { Button, EmptyRow, ErrorBox, Field, Input, PageHeader, Select } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useLocations } from '../lib/catalog'
import type { ApiList, AvailableUnit, StockRow } from '../lib/types'
import { useAfterStamp, withMinTime } from '../lib/registerProgress'
import FormFooter from '../components/FormFooter'
import { mergePicks, type StockPick } from '../lib/stockPicks'

interface Line extends StockPick { key: number }


export default function NewTransfer() {
  const leave = useLeaveTab()
  const qc = useQueryClient()
  const locations = useLocations()
  const { user } = useAuth()
  const scope = useQuery({
    queryKey: ['auth-store', user?.id],
    queryFn: () => api<{ data: { stores: { id: number }[]; can_all: boolean } }>('/auth/store').then((r) => r.data),
    staleTime: Infinity,
  })
  // Se saca stock de los almacenes y de las tiendas propias; de las demás, solo quien ve todas (el servidor lo exige)
  const origins = locations.data?.filter((l) => l.store_id === null || scope.data?.can_all || scope.data?.stores.some((s) => s.id === l.store_id))
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [date, setDate] = useState(isoDate)
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [nextKey, setNextKey] = useState(1)
  const [stockOpen, setStockOpen] = useState(false)

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  function changeOrigin(v: string) {
    setFromId(v)
    // Al cambiar el origen, los equipos elegidos ya no valen
    setLines((ls) => ls.map((l) => (l.product.tracking_type === 'UNIT' ? { ...l, unitIds: [], quantity: 0 } : l)))
  }

  function addPicks(picks: StockPick[]) {
    setLines((ls) => mergePicks(ls, picks, (p, i) => ({ key: nextKey + i, ...p })))
    setNextKey(nextKey + picks.length)
    setStockOpen(false)
  }

  // La animación espera a la respuesta; al confirmar se ve el sello un momento y recién se vuelve a la lista
  const afterStamp = useAfterStamp()
  const top = useRef<HTMLFormElement>(null)
  const save = useMutation({
    mutationFn: () => withMinTime(api('/transfers', {
      method: 'POST',
      body: {
        from_location_id: Number(fromId), to_location_id: Number(toId), date, note: note || null,
        lines: lines.map((l) => ({ product_id: l.product.id, quantity: l.quantity, unit_ids: l.unitIds })),
      },
    })),
    onError: () => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), // el motivo sale arriba
    onSuccess: () => {
      for (const k of ['transfers', 'stock', 'stock-units', 'stock-monitor', 'stock-flow', 'units']) qc.invalidateQueries({ queryKey: [k] })
      afterStamp(() => leave('/compras/movimientos'))
    },
  })

  const placeName = (id: string) => locations.data?.find((l) => String(l.id) === id)?.name ?? ''
  const pieces = lines.reduce((s, l) => s + (l.quantity || 0), 0)
  const sameLocation = fromId !== '' && fromId === toId

  return (
    <form ref={top} onSubmit={(e: FormEvent) => { e.preventDefault(); if (!save.isPending && !save.isSuccess) save.mutate() }}>
      <PageHeader title="Nuevo movimiento de stock"
        actions={<Link to="/compras/movimientos"><Button variant="secondary" type="button"><ArrowLeft size={16} /> Volver</Button></Link>} />
      <ErrorBox error={save.error} />

      <section data-tour="mov-datos" className="mb-4 grid items-end gap-3 rounded-xl border border-slate-200 bg-surface shadow-card p-4 sm:grid-cols-[1fr_auto_1fr]">
        <Field label="Desde (origen) *">
          <Select required value={fromId} onChange={(e) => changeOrigin(e.target.value)}>
            <option value="">— Elegir —</option>
            {origins?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </Field>
        <ArrowRight className="mb-2 hidden text-slate-400 sm:block" />
        <Field label="Hacia (destino) *" error={sameLocation ? 'Debe ser distinto del origen' : undefined}>
          <Select required value={toId} onChange={(e) => setToId(e.target.value)}>
            <option value="">— Elegir —</option>
            {locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </Field>
        <Field label="Fecha *"><Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <div className="hidden sm:block" />
        <Field label="Nota"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: reposición de tienda" /></Field>
      </section>

      <section data-tour="mov-productos" className="mb-4 rounded-xl border border-slate-200 bg-surface shadow-card">
        <div className="border-b border-slate-200 p-3">
          {fromId ? (
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-0 max-w-xl flex-1 basis-64">
                <ProductPicker onPick={(p) => {
                  setLines((ls) => [...ls, { key: nextKey, product: p, quantity: p.tracking_type === 'UNIT' ? 0 : 1, unitIds: [] }])
                  setNextKey((k) => k + 1)
                }} />
              </div>
              <Button type="button" variant="secondary" className="max-sm:w-full" onClick={() => setStockOpen(true)}><Boxes size={16} /> Ver stock de origen</Button>
              {stockOpen && <StockDialog locationId={Number(fromId)} place={placeName(fromId)} doc="movimiento" lines={lines} onAdd={addPicks} onClose={() => setStockOpen(false)} />}
            </div>
          ) : <p className="text-sm text-slate-500">Elige primero la ubicación de origen.</p>}
        </div>
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Producto</th><th className="w-28 px-3 py-2 text-right">En origen</th><th className="w-28 px-3 py-2">Mover</th><th className="w-10" /></tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <LineRow key={l.key} line={l} fromId={Number(fromId)} onChange={(patch) => update(l.key, patch)}
                onRemove={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
            ))}
            {lines.length === 0 && <EmptyRow cols={4}>Agrega los productos que vas a mover.</EmptyRow>}
          </tbody>
        </table>
      </section>

      <FormFooter busy={save.isPending} label="Registrar movimiento" dirty={lines.length > 0}
        problems={[
          !fromId && 'Elige el origen', !toId && 'Elige el destino', sameLocation && 'El origen y el destino deben ser distintos',
          lines.length === 0 && 'Agrega al menos un producto', lines.some((l) => l.quantity <= 0) && 'Revisa las cantidades',
        ].filter(Boolean) as string[]} />
      {(save.isPending || save.isSuccess) && (
        <RegisterProgress done={save.isSuccess} what="movimiento" customer={`${placeName(fromId)} → ${placeName(toId)}`}
          details={[`${lines.length} ${lines.length === 1 ? 'producto' : 'productos'}`, `${pieces} ${pieces === 1 ? 'unidad' : 'unidades'}`]}
          saving="Moviendo el stock de una ubicación a otra" opening="Stock actualizado · volviendo a Movimientos…" />
      )}
    </form>
  )
}

function LineRow({ line, fromId, onChange, onRemove }: {
  line: Line
  fromId: number
  onChange: (patch: Partial<Line>) => void
  onRemove: () => void
}) {
  const isUnit = line.product.tracking_type === 'UNIT'
  const stock = useQuery({
    queryKey: ['stock', 'at', fromId, line.product.id],
    queryFn: () => api<ApiList<StockRow>>('/stock', { query: { location_id: fromId, product_id: line.product.id, only_available: false } })
      .then((r) => r.data[0]?.quantity ?? 0),
    enabled: !!fromId,
  })
  const units = useQuery({
    queryKey: ['units', 'available', fromId, line.product.id],
    queryFn: () => api<ApiList<AvailableUnit>>('/inv/units/available', { query: { product_id: line.product.id, location_id: fromId } }).then((r) => r.data),
    enabled: isUnit && !!fromId,
  })
  const available = stock.data ?? 0
  const over = !isUnit && line.quantity > available

  function toggle(id: number) {
    const ids = line.unitIds.includes(id) ? line.unitIds.filter((x) => x !== id) : [...line.unitIds, id]
    onChange({ unitIds: ids, quantity: ids.length })
  }

  return (
    <tr className="border-t border-slate-100 align-top">
      <td className="rt-title px-3 py-2">
        <div className="font-medium">{line.product.name}</div>
        <div className="text-xs text-slate-500">{line.product.code}</div>
        {isUnit && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {units.data?.map((u) => (
              <label key={u.id} className={`flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[0.6875rem] max-sm:gap-2 max-sm:px-2.5 max-sm:py-1.5 max-sm:text-xs ${line.unitIds.includes(u.id) ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
                <input type="checkbox" className="accent-brand-600" checked={line.unitIds.includes(u.id)} onChange={() => toggle(u.id)} />
                {Object.values(u.identifiers).join(' / ')}
              </label>
            ))}
            {units.data?.length === 0 && <span className="text-xs text-red-600">No hay equipos de este producto en el origen.</span>}
          </div>
        )}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{stock.isPending ? '…' : available}</td>
      <td className="px-3 py-2">
        {isUnit ? <span className="tabular-nums">{line.quantity} equipo(s)</span> : (
          <>
            <Input type="number" min={1} max={available || undefined} required value={line.quantity}
              onChange={(e) => onChange({ quantity: Number(e.target.value) })} className={over ? 'border-red-400' : ''} />
            {over && <span className="text-xs text-red-600">Excede lo disponible</span>}
          </>
        )}
      </td>
      <td className="rt-check px-2 py-2">
        <button type="button" className="rounded p-1 text-red-500 hover:bg-red-50" onClick={onRemove} title="Quitar" aria-label="Quitar producto"><Trash2 size={15} /></button>
      </td>
    </tr>
  )
}
