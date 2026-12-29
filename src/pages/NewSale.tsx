import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLeaveTab } from '../lib/tabs'
import ProductPicker from '../components/ProductPicker'
import RegisterProgress from '../components/RegisterProgress'
import { CustomerPicker, LineRow, cents, fromCents, linePayload, newLine, type SaleLine } from '../components/SaleLines'
import { Button, ErrorBox, Field, Input, PageHeader, Select } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useEmployees, useLocations, usePaymentMethods, useStores } from '../lib/catalog'
import { IssuerPicker } from '../components/EDocs'
import { useDraftSplit, useEmissionPoints } from '../lib/edocs'
import { money, isoDate } from '../lib/format'
import type { ApiResponse, Customer, Sale } from '../lib/types'
import { useAfterStamp, withMinTime } from '../lib/registerProgress'
import { PaymentTerms } from '../components/PaymentTerms'
import { newTerms, termProblem, termRows } from '../lib/schedule'
import FormFooter from '../components/FormFooter'


/** Venta con boleta (T) al contado, o con factura (I) al contado o al crédito. */
/** Solo dígitos; al salir del campo se completa con ceros a la izquierda (serie 004, número 000123). */
const digits = (v: string) => v.replace(/\D/g, '')
const pad = (v: string, n: number) => (v ? v.padStart(n, '0') : v)

export default function NewSale({ type }: { type: 'T' | 'I' }) {
  const isInvoice = type === 'I'
  const label = isInvoice ? 'factura' : 'boleta'
  const leave = useLeaveTab()
  const qc = useQueryClient()
  const { user } = useAuth()
  const stores = useStores()
  const methods = usePaymentMethods()
  const employees = useEmployees()
  const locations = useLocations()

  const [storeId, setStoreId] = useState('')
  const [series, setSeries] = useState('')
  const [num, setNum] = useState('')
  const [date, setDate] = useState(isoDate)
  const [salesmanId, setSalesmanId] = useState(user ? String(user.id) : '')
  const [methodId, setMethodId] = useState('2')
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [name, setName] = useState('')
  const [idn, setIdn] = useState('')
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<SaleLine[]>([])
  const [nextKey, setNextKey] = useState(1)
  const [terms, setTerms] = useState(() => newTerms(isoDate()))

  // Con la empresa en producción, el comprobante es electrónico: el sistema pone la serie y el número, con fecha de hoy
  const emission = useEmissionPoints(Number(storeId) || null)
  const points = (emission.data ?? []).filter((p) => p.environment === 'PRODUCCION')
  const [paper, setPaper] = useState(false)
  const electronic = points.length > 0 && !paper
  // Cada empresa emite lo que salió de sus almacenes: puede haber más de un comprobante
  const ready = lines.filter((l) => l.quantity > 0)
  const split = useDraftSplit(Number(storeId) || null, ready.map((l) => `${l.product.id}:${l.quantity}:${l.unitIds.join('.')}`), electronic)
  const parts = (split.data?.parts ?? []).filter((p) => ready[p.line]).map((p) => ({ ...p, owner: p.issuer_id ?? ready[p.line].issuerId ?? null }))
  const companies = (split.data?.companies ?? []).map((c) => {
    const own = parts.filter((p) => p.owner === c.id)
    return { ...c, parts: own, cents: own.reduce((t, p) => t + cents(ready[p.line].price) * p.quantity, 0) }
  }).filter((c) => c.parts.length > 0)
  const companyName = (id: number) => split.data?.companies.find((c) => c.id === id)?.name ?? ''
  const seriesOf = (c: (typeof companies)[number]) => (isInvoice ? c.point?.invoice_series : c.point?.ticket_series)

  const location = locations.data?.find((l) => l.store_id === Number(storeId))
  const totalCents = lines.reduce((s, l) => s + cents(l.price) * (l.quantity || 0), 0)
  const base = electronic ? isoDate() : date
  const update = (key: number, patch: Partial<SaleLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  function pickCustomer(c: Customer | null) {
    setCustomer(c)
    if (c && !isInvoice) {
      setName(c.name)
      setIdn(c.dni ?? '')
      setAddress(c.address ?? '')
    }
  }

  function changeStore(v: string) {
    setStoreId(v)
    setPaper(false)
    setLines((ls) => ls.map((l) => (l.product.tracking_type === 'UNIT' ? { ...l, unitIds: [], quantity: 0 } : l)))
  }

  // La animación espera a la respuesta; al confirmar se ve el sello un momento y recién se abre la venta
  const afterStamp = useAfterStamp()
  const top = useRef<HTMLFormElement>(null)
  const save = useMutation({
    mutationFn: () => withMinTime(api<ApiResponse<Sale>>('/sales', {
      method: 'POST',
      body: {
        voucher_type: type, store_id: Number(storeId),
        ...(electronic ? { electronic: true, date: isoDate() } : { voucher_series: Number(series), voucher_num: Number(num), date }),
        customer_id: customer?.id ?? null, cus_name: name.trim(), cus_idn: idn.trim(), cus_address: address.trim() || null,
        paymentmethod_id: Number(methodId), salesman_id: salesmanId ? Number(salesmanId) : null, note: note || null,
        installments: isInvoice ? termRows(terms, totalCents) : [],
        lines: lines.map((l) => ({ ...linePayload(l), issuer_id: l.issuerId ?? null })),
      },
    })),
    onError: () => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), // el motivo sale arriba
    onSuccess: (r) => {
      for (const k of ['sales', 'stock', 'units', 'edocs']) qc.invalidateQueries({ queryKey: [k] })
      afterStamp(() => leave(`/creditos/ventas?ver=${r.data.id}`))
    },
  })

  const idnOk = isInvoice ? /^\d{11}$/.test(idn.trim()) : idn.trim() === '' || /^\d{8}$/.test(idn.trim())
  const problems = [
    !name.trim() && (isInvoice ? 'Escribe la razón social' : 'Escribe el nombre del cliente'),
    !idnOk && (isInvoice ? 'El RUC debe tener 11 dígitos' : 'El DNI debe tener 8 dígitos'),
    isInvoice && !address.trim() && 'La factura necesita la dirección del cliente',
    electronic && !isInvoice && companies.some((c) => c.cents > 70000) && !idn.trim() && 'Una boleta de más de S/ 700 necesita el DNI del cliente',
    !!storeId && emission.isPending && 'Revisando cómo emite esta tienda…',
    emission.isError && 'No se pudo revisar cómo emite esta tienda: vuelve a elegirla',
    lines.length === 0 && 'Agrega al menos un producto',
    isInvoice && termProblem(terms, totalCents, base),
    electronic && terms.credit && companies.length > 1 && 'Al crédito, los productos deben ser de una sola empresa: registra una venta por cada una',
    electronic && split.isFetching && 'Revisando de qué almacén salió cada producto…',
    electronic && split.isError && 'No se pudo revisar qué empresa emite cada producto',
    electronic && parts.some((p) => p.state === 'SIN_EMPRESA') && 'Hay productos de un almacén sin empresa asignada',
    electronic && parts.some((p) => p.state === 'ELEGIR' && !p.owner) && 'Elige qué empresa emite cada producto',
    ...(electronic ? companies.map((c) => (c.environment !== 'PRODUCCION' ? `${c.name} todavía no emite comprobantes reales`
      : !c.point && `${c.name} no tiene punto de emisión en esta tienda`)) : []),
    lines.some((l) => l.quantity <= 0 || cents(l.price) <= 0) && 'Revisa cantidades, precios y equipos elegidos',
  ].filter(Boolean) as string[]

  return (
    <form ref={top} onSubmit={(e: FormEvent) => { e.preventDefault(); if (!save.isPending && !save.isSuccess) save.mutate() }}>
      <PageHeader title={`Registrar venta con ${label}`}
        actions={<Link to="/creditos/ventas"><Button variant="secondary" type="button"><ArrowLeft size={16} /> Volver</Button></Link>} />
      <ErrorBox error={save.error} />

      <section data-tour="venta-datos" className="mb-4 rounded-xl border border-slate-200 bg-surface shadow-card p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Comprobante</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="Tienda *" className="lg:col-span-2">
            <Select required value={storeId} onChange={(e) => changeStore(e.target.value)}>
              <option value="">— Elegir —</option>
              {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          {points.length > 0 && (
            <Field label="Comprobante *" className="sm:col-span-2 lg:col-span-2">
              <Select value={paper ? 'paper' : 'electronic'} onChange={(e) => setPaper(e.target.value === 'paper')}>
                <option value="electronic">Electrónico</option>
                <option value="paper">Del talonario (a mano)</option>
              </Select>
            </Field>
          )}
          {electronic ? (
            <div className="self-end rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-800 sm:col-span-3 lg:col-span-2">
              El número lo pone el sistema al registrar, con fecha de hoy. Se emite una {label} por cada empresa.
            </div>
          ) : <>
          <Field label="Serie *">
            <Input inputMode="numeric" maxLength={3} required pattern="(?!0+$)[0-9]{1,3}" title="Serie de 3 dígitos, distinta de 000"
              value={series} onChange={(e) => setSeries(digits(e.target.value))} onBlur={() => setSeries((v) => pad(v, 3))} placeholder="000" />
          </Field>
          <Field label="Número *">
            <Input inputMode="numeric" maxLength={7} required pattern="(?!0+$)[0-9]{1,7}" title={`Número de ${label}: hasta 7 dígitos, distinto de 000000`}
              value={num} onChange={(e) => setNum(digits(e.target.value))} onBlur={() => setNum((v) => pad(v, 6))} placeholder="000000" />
          </Field>
          <Field label="Fecha *"><Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          </>}
          <Field label="Forma de pago">
            <Select value={methodId} onChange={(e) => setMethodId(e.target.value)}>
              {methods.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </Field>
          <Field label="Vendedor" className="lg:col-span-2">
            <Select value={salesmanId} onChange={(e) => setSalesmanId(e.target.value)}>
              <option value="">— Sin vendedor —</option>
              {employees.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </Field>
          <Field label="Nota" className="sm:col-span-2 lg:col-span-4">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={isInvoice ? 'Ej.: orden de compra 123' : 'Ej.: venta al contado'} />
          </Field>
        </div>
      </section>

      <section data-tour="venta-cliente" className="mb-4 rounded-xl border border-slate-200 bg-surface shadow-card p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Cliente</h2>
        <div className="mb-3">
          {customer ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="rounded bg-brand-50 px-2 py-0.5 text-brand-700">Socio: {customer.name}</span>
              <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100" title="Quitar socio" onClick={() => setCustomer(null)}><X size={14} /></button>
            </div>
          ) : (
            <CustomerPicker onPick={pickCustomer} autoFocus={false}
              placeholder={isInvoice ? 'Opcional: vincular a un socio…' : 'Opcional: buscar socio para llenar sus datos…'} />
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label={isInvoice ? 'RUC *' : 'DNI'}>
            <Input inputMode="numeric" maxLength={isInvoice ? 11 : 8} value={idn} onChange={(e) => setIdn(e.target.value.replace(/\D/g, ''))}
              placeholder={isInvoice ? '11 dígitos' : 'Opcional, 8 dígitos'} className={idn && !idnOk ? 'border-red-400' : ''} />
          </Field>
          <Field label={isInvoice ? 'Razón social *' : 'Nombre *'} className="sm:col-span-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={isInvoice ? 'EMPRESA S.A.C.' : 'Ej.: CLIENTES VARIOS'} />
          </Field>
          <Field label={isInvoice ? 'Dirección fiscal *' : 'Dirección'} className="sm:col-span-3">
            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
        </div>
      </section>

      <section data-tour="venta-productos" className="mb-4 rounded-xl border border-slate-200 bg-surface shadow-card">
        <div className="border-b border-slate-200 p-3">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Productos</h2>
          {location ? (
            <ProductPicker onPick={(p) => { setLines((ls) => [...ls, newLine(nextKey, p)]); setNextKey((k) => k + 1) }} />
          ) : <p className="text-sm text-slate-500">{storeId ? 'La tienda no tiene ubicación de inventario.' : 'Elige primero la tienda: los productos salen de su stock.'}</p>}
        </div>
        <div className="overflow-x-auto">
          <table className="rtable w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr><th className="px-3 py-2">Producto</th><th className="w-24 px-3 py-2 text-right">En tienda</th><th className="w-28 px-3 py-2">Cantidad</th><th className="w-36 px-3 py-2">Precio</th><th className="w-32 px-3 py-2 text-right">Total</th><th className="w-10" /></tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <LineRow key={l.key} line={l} locationId={location?.id ?? 0} onChange={(patch) => update(l.key, patch)}
                  onRemove={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} />
              ))}
              {lines.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">Agrega los productos vendidos.</td></tr>}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 font-semibold">
                <td colSpan={4} className="px-3 py-2 text-right">{electronic ? 'Total' : 'Total (precios con IGV)'}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{money(fromCents(totalCents))}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {isInvoice && (
        <section className="mb-4 rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Cómo paga el cliente</h2>
          <PaymentTerms value={terms} onChange={setTerms} total={totalCents} base={base} />
        </section>
      )}

      {electronic && ready.length > 0 && (
        <section className="mb-4 rounded-xl border border-slate-200 bg-surface p-4 text-sm shadow-card">
          <h2 className="mb-2 font-semibold text-slate-700">{companies.length > 1 ? `Se emitirán ${companies.length} ${label}s` : `Se emitirá una ${label}`}</h2>
          <ErrorBox error={split.error} />
          {split.isPending && <p className="text-xs text-slate-500">Revisando de qué almacén salió cada producto…</p>}
          {companies.map((c) => (
            <div key={c.id} className="flex items-start justify-between gap-3 border-t border-slate-100 py-2 first-of-type:border-0">
              <div className="min-w-0"><p className="font-medium">{c.name}{seriesOf(c) && <span className="ml-1.5 font-mono text-xs text-slate-500">{seriesOf(c)}</span>}</p>
                <p className="text-xs text-slate-500">{c.parts.map((p) => `${p.quantity} × ${p.description}`).join(' · ')}</p>
                {c.environment !== 'PRODUCCION' ? <p className="text-xs text-amber-700">Todavía no emite comprobantes reales.</p>
                  : !c.point && <p className="text-xs text-amber-700">Falta su punto de emisión en esta tienda.</p>}</div>
              <div className="shrink-0 text-right"><p className="font-semibold tabular-nums">{money(fromCents(c.cents))}</p>
                {c.point && <p className="text-xs text-slate-500">{c.point.igv_mode === 'GRAVADO' ? 'Incluye IGV' : 'Exonerada'}</p>}</div>
            </div>
          ))}
          {parts.some((p) => p.state === 'ELEGIR') && (
            <div className="mt-2 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
              <p>No se sabe con certeza de qué almacén salió. Elige qué empresa lo emite:</p>
              {parts.filter((p) => p.state === 'ELEGIR').map((p) => <IssuerPicker key={ready[p.line].key} part={p} name={companyName} value={ready[p.line].issuerId}
                onChange={(v) => update(ready[p.line].key, { issuerId: v })} />)}
            </div>
          )}
          {parts.filter((p) => p.state === 'SIN_EMPRESA').map((p) => (
            <p key={`${p.line}-${p.quantity}`} className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
              {p.description}: salió de {p.warehouses.join(' y ')}, que no tiene empresa asignada. Se asigna en Configuración de emisión.</p>
          ))}
        </section>
      )}

      <FormFooter problems={problems} busy={save.isPending} label={`Registrar ${label}`}
        dirty={lines.length > 0 || num !== '' || name.trim() !== ''}
        summary={<>Total <b className="ml-1 text-base tabular-nums">{money(fromCents(totalCents))}</b></>} />
      {(save.isPending || save.isSuccess) && (
        <RegisterProgress done={save.isSuccess} what={label} code={electronic ? companies.map(seriesOf).join(' y ') : `${pad(series, 3)}-${pad(num, 6)}`} customer={name.trim()}
          details={[money(fromCents(totalCents)), `${lines.length} ${lines.length === 1 ? 'producto' : 'productos'}`]}
          saving="Guardando comprobante, productos y stock" opening="Abriendo la venta…" />
      )}
    </form>
  )
}
