import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLeaveTab } from '../lib/tabs'
import { Button, EmptyRow, ErrorBox, Field, Input, PageHeader, Select, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { useCurrencies, useLocations, useTrackingTemplates } from '../lib/catalog'
import { money, isoDate } from '../lib/format'
import ProductPicker from '../components/ProductPicker'
import RegisterProgress from '../components/RegisterProgress'
import type { ApiList, ApiResponse, Buy, Product, Supplier, TrackingTemplate } from '../lib/types'
import { useAfterStamp, withMinTime } from '../lib/registerProgress'
import FormFooter from '../components/FormFooter'

const IGV = 0.18
type TaxMode = 'free' | 'net' | 'gross'

interface Line {
  key: number
  product: Product
  quantity: number
  buyprice: string
  units: Record<number, string>[] // por unidad: template_line_id -> valor
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** Mismo cálculo que el backend (app/services/inventory.py::line_amounts). */
function lineTotals(price: number, qty: number, mode: TaxMode) {
  const amount = r2(price * qty)
  if (mode === 'free') return { subtotal: amount, tax: 0, total: amount }
  if (mode === 'gross') { const subtotal = r2(amount / (1 + IGV)); return { subtotal, tax: r2(amount - subtotal), total: amount } }
  const tax = r2(amount * IGV)
  return { subtotal: amount, tax, total: r2(amount + tax) }
}


export default function NewBuy() {
  const leave = useLeaveTab()
  const qc = useQueryClient()
  const locations = useLocations()
  const currencies = useCurrencies()
  const templates = useTrackingTemplates()
  const [locationId, setLocationId] = useState('')
  const [supplier, setSupplier] = useState<Supplier | null>(null)
  const [voucherType, setVoucherType] = useState<'I' | 'T'>('I')
  const [series, setSeries] = useState('')
  const [num, setNum] = useState('')
  const [date, setDate] = useState(isoDate)
  const [currencyId, setCurrencyId] = useState(1)
  const [rate, setRate] = useState('1.00')
  const [taxMode, setTaxMode] = useState<TaxMode>('free')
  const [guideS, setGuideS] = useState('')
  const [guideC, setGuideC] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [nextKey, setNextKey] = useState(1)

  const currency = currencies.data?.find((c) => c.id === currencyId)
  const sign = currency?.sign ?? 'S/.'
  const tplById = useMemo(() => new Map((templates.data ?? []).map((t) => [t.id, t])), [templates.data])

  const totals = lines.reduce(
    (acc, l) => {
      const t = lineTotals(Number(l.buyprice) || 0, l.quantity, taxMode)
      return { subtotal: acc.subtotal + t.subtotal, tax: acc.tax + t.tax, total: acc.total + t.total }
    },
    { subtotal: 0, tax: 0, total: 0 },
  )

  function addProduct(p: Product) {
    setLines((ls) => [...ls, { key: nextKey, product: p, quantity: 1, buyprice: '', units: p.tracking_type === 'UNIT' ? [{}] : [] }])
    setNextKey((k) => k + 1)
  }
  function update(key: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l) => {
      if (l.key !== key) return l
      const next = { ...l, ...patch }
      if (next.product.tracking_type === 'UNIT' && patch.quantity !== undefined) {
        const n = Math.max(0, Math.min(patch.quantity, 500))
        next.units = Array.from({ length: n }, (_, i) => l.units[i] ?? {})
      }
      return next
    }))
  }

  // La animación espera a la respuesta; al confirmar se ve el sello un momento y recién se vuelve a la lista
  const afterStamp = useAfterStamp()
  const top = useRef<HTMLFormElement>(null)
  const save = useMutation({
    mutationFn: () => withMinTime(api<ApiResponse<Buy>>('/buys', {
      method: 'POST',
      body: {
        location_id: Number(locationId), supplier_id: supplier?.id, currency_id: currencyId,
        conversionrate: currency?.iso_code === 'PEN' ? '1.00' : rate,
        voucher_type: voucherType, voucher_series: Number(series), voucher_num: Number(num), date,
        remission_guides: guideS || null, remission_guidec: guideC || null,
        buypricetaxed: taxMode === 'gross', tax_free: taxMode === 'free', note: note || null,
        lines: lines.map((l) => ({
          product_id: l.product.id, quantity: l.quantity, buyprice: l.buyprice || '0',
          units: l.units.map((u) => ({
            identifiers: Object.entries(u).filter(([, v]) => v.trim()).map(([id, value]) => ({ template_line_id: Number(id), value: value.trim() })),
          })),
        })),
      },
    })),
    onError: () => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), // el motivo sale arriba
    onSuccess: () => {
      for (const k of ['buys', 'stock', 'stock-units', 'stock-monitor', 'stock-flow', 'units']) qc.invalidateQueries({ queryKey: [k] })
      afterStamp(() => leave('/compras'))
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!save.isPending && !save.isSuccess) save.mutate()
  }

  return (
    <form ref={top} onSubmit={onSubmit}>
      <PageHeader title="Nueva compra" actions={<Link to="/compras"><Button variant="secondary" type="button"><ArrowLeft size={16} /> Volver</Button></Link>} />
      <ErrorBox error={save.error} />

      <section data-tour="compra-datos" className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-surface shadow-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Ingresa a (ubicación) *" className="lg:col-span-2">
          <Select required value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">— Elegir almacén o tienda —</option>
            <optgroup label="Almacenes">{locations.data?.filter((l) => l.type_code === 'WAREHOUSE').map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>
            <optgroup label="Tiendas">{locations.data?.filter((l) => l.type_code === 'STORE').map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>
          </Select>
        </Field>
        <Field label="Proveedor *" className="lg:col-span-2"><SupplierPicker value={supplier} onChange={setSupplier} /></Field>
        <Field label="Comprobante *">
          <Select value={voucherType} onChange={(e) => setVoucherType(e.target.value as 'I' | 'T')}>
            <option value="I">Factura</option><option value="T">Boleta</option>
          </Select>
        </Field>
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <Field label="Serie *"><Input required inputMode="numeric" value={series} onChange={(e) => setSeries(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Número *"><Input required inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value.replace(/\D/g, ''))} /></Field>
        </div>
        <Field label="Fecha *"><Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Moneda">
            <Select value={currencyId} onChange={(e) => setCurrencyId(Number(e.target.value))}>
              {currencies.data?.map((c) => <option key={c.id} value={c.id}>{c.iso_code}</option>)}
            </Select>
          </Field>
          {currency && currency.iso_code !== 'PEN' && (
            <Field label="Tipo de cambio"><Input required type="number" step="0.01" min="0.01" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
          )}
        </div>
        <Field label="IGV" className="lg:col-span-2">
          <div className="flex flex-wrap gap-4 pt-1.5 text-sm">
            {([['free', 'Exonerado'], ['net', 'Precio sin IGV (+18%)'], ['gross', 'Precio incluye IGV']] as const).map(([v, label]) => (
              <label key={v} className="flex items-center gap-1.5">
                <input type="radio" name="tax" className="accent-brand-600" checked={taxMode === v} onChange={() => setTaxMode(v)} /> {label}
              </label>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Guía remisión serie"><Input maxLength={7} value={guideS} onChange={(e) => setGuideS(e.target.value)} /></Field>
          <Field label="Guía remisión correl."><Input maxLength={7} value={guideC} onChange={(e) => setGuideC(e.target.value)} /></Field>
        </div>
        <Field label="Nota"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </section>

      <section data-tour="compra-productos" className="mb-4 rounded-xl border border-slate-200 bg-surface shadow-card">
        <div className="border-b border-slate-200 p-3"><ProductPicker onPick={addProduct} /></div>
        <div className="overflow-x-auto">
          <table className="rtable w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr><th className="px-3 py-2">Producto</th><th className="w-24 px-3 py-2">Cant.</th><th className="w-32 px-3 py-2">Precio unit.</th>
                <th className="w-32 px-3 py-2 text-right">Total</th><th className="w-10" /></tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const t = lineTotals(Number(l.buyprice) || 0, l.quantity, taxMode)
                const tpl = l.product.unit_tracking_template_id ? tplById.get(l.product.unit_tracking_template_id) : undefined
                return (
                  <tr key={l.key} className="border-t border-slate-100 align-top">
                    <td className="rt-title px-3 py-2">
                      <div className="font-medium">{l.product.name}</div>
                      <div className="text-xs text-slate-500">{l.product.code}{l.product.model && ` · ${l.product.model}`}</div>
                      {l.product.tracking_type === 'UNIT' && <UnitInputs tpl={tpl} units={l.units} onChange={(units) => update(l.key, { units })} />}
                    </td>
                    <td className="px-3 py-2"><Input type="number" min={1} required value={l.quantity} onChange={(e) => update(l.key, { quantity: Number(e.target.value) })} /></td>
                    <td className="px-3 py-2"><Input type="number" min={0} step="0.01" required value={l.buyprice} onChange={(e) => update(l.key, { buyprice: e.target.value })} /></td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(t.total, sign)}</td>
                    <td className="rt-check px-2 py-2">
                      <button type="button" className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} title="Quitar" aria-label="Quitar producto"><Trash2 size={15} /></button>
                    </td>
                  </tr>
                )
              })}
              {lines.length === 0 && <EmptyRow cols={5}>Busca y agrega productos a la compra.</EmptyRow>}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="w-64 space-y-1 text-sm max-sm:w-full">
          <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{money(totals.subtotal, sign)}</span></div>
          <div className="flex justify-between"><span>IGV</span><span className="tabular-nums">{money(totals.tax, sign)}</span></div>
          <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-semibold"><span>Total</span><span className="tabular-nums">{money(totals.total, sign)}</span></div>
        </div>
      </div>
      <FormFooter problems={[!supplier && 'Elige el proveedor', lines.length === 0 && 'Agrega al menos un producto'].filter(Boolean) as string[]}
        busy={save.isPending} label="Registrar compra" dirty={lines.length > 0}
        summary={<>Total <b className="ml-1 text-base tabular-nums">{money(totals.total, sign)}</b></>} />
      {(save.isPending || save.isSuccess) && (
        <RegisterProgress done={save.isSuccess} what="compra" code={`${voucherType === 'I' ? 'Factura' : 'Boleta'} ${series.padStart(3, '0')}-${num.padStart(6, '0')}`} customer={supplier?.name ?? ''}
          details={[money(totals.total, sign), `${lines.length} ${lines.length === 1 ? 'producto' : 'productos'}`]}
          saving="Guardando comprobante e ingresando el stock" opening="Stock actualizado · volviendo a Compras…" />
      )}
    </form>
  )
}

function UnitInputs({ tpl, units, onChange }: { tpl?: TrackingTemplate; units: Record<number, string>[]; onChange: (u: Record<number, string>[]) => void }) {
  if (!tpl) return <p className="mt-1 text-xs text-red-600">El producto no tiene plantilla de series configurada.</p>
  return (
    <div className="mt-2 space-y-1">
      {units.map((u, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1">
          <span className="w-6 text-right text-xs text-slate-400">{i + 1}.</span>
          {tpl.lines.map((tl) => (
            <Input key={tl.id} className="w-44 font-mono text-xs max-sm:!w-auto max-sm:min-w-32 max-sm:flex-1" placeholder={tl.field_label} required={tl.is_required} value={u[tl.id] ?? ''}
              onChange={(e) => onChange(units.map((x, j) => (j === i ? { ...x, [tl.id]: e.target.value } : x)))} />
          ))}
        </div>
      ))}
    </div>
  )
}

function SupplierPicker({ value, onChange }: { value: Supplier | null; onChange: (s: Supplier | null) => void }) {
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const results = useQuery({
    queryKey: ['supplier-search', q],
    queryFn: () => api<ApiList<Supplier>>('/suppliers', { query: { q, take: 15, active: true } }).then((r) => r.data),
    enabled: q.length >= 2,
  })
  if (value) {
    return (
      <div className="flex items-center gap-2">
        <span className="flex-1 truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm">{value.name} · {value.idn}</span>
        <Button variant="secondary" type="button" onClick={() => onChange(null)}>Cambiar</Button>
      </div>
    )
  }
  return (
    <div className="relative">
      <Input placeholder="Buscar por nombre o RUC…" value={text} onChange={(e) => setText(e.target.value)} />
      {q.length >= 2 && results.data && (
        <ul className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto pop-in rounded-lg border border-slate-200 bg-surface shadow-lg">
          {results.data.map((s) => (
            <li key={s.id}><button type="button" className="w-full px-3 py-1.5 text-left text-sm hover:bg-brand-50" onClick={() => onChange(s)}>{s.name} <span className="text-xs text-slate-500">{s.idn}</span></button></li>
          ))}
          {results.data.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Sin resultados</li>}
        </ul>
      )}
    </div>
  )
}
