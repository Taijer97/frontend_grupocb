import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boxes, ArrowLeft, RefreshCw, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLeaveTab } from '../lib/tabs'
import ProductPicker from '../components/ProductPicker'
import StockDialog from '../components/StockDialog'
import { mergePicks, type StockPick } from '../lib/stockPicks'
import RegisterProgress from '../components/RegisterProgress'
import { CustomerPicker, LineRow, cents, fromCents, linePayload, newLine, type SaleLine as Line } from '../components/SaleLines'
import { Button, ErrorBox, Field, Input, PageHeader, Select } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useAgreements, useEmployees, useLocations, usePaymentMethods, useStores } from '../lib/catalog'
import { fmtDate, money, isoDate } from '../lib/format'
import { addMonths, schedule } from '../lib/schedule'
import { toast } from '../lib/toast'
import type { ApiList, ApiResponse, Credit, Customer, Refinanceable } from '../lib/types'
import { useAfterStamp, withMinTime } from '../lib/registerProgress'
import FormFooter from '../components/FormFooter'

interface Row { date: string; amount: string }


/** Cuotas de un monto fijo: tantas como hagan falta; la última es el saldo que queda (igual o menor). */
function scheduleByAmount(totalCents: number, eachCents: number, first: string): Row[] {
  if (eachCents <= 0 || !first || totalCents <= 0) return []
  const n = Math.ceil(totalCents / eachCents)
  if (n > MAX_INSTALLMENTS) return []
  return Array.from({ length: n }, (_, k) => ({
    date: addMonths(first, k),
    amount: fromCents(k === n - 1 ? totalCents - eachCents * (n - 1) : eachCents),
  }))
}

const MAX_INSTALLMENTS = 120

/**
 * Cronograma con la 1.ª cuota fija (la cuota del crédito anterior que se está descontando este mes):
 * esa va primero y el resto se reparte desde el mes siguiente, con el ajuste en la última.
 */
function withFixedFirst(totalCents: number, fixedCents: number, first: string, rest: (cents: number, from: string) => Row[]): Row[] {
  if (fixedCents <= 0) return rest(totalCents, first)
  if (!first || fixedCents >= totalCents) return []
  const tail = rest(totalCents - fixedCents, addMonths(first, 1))
  return tail.length ? [{ date: first, amount: fromCents(fixedCents) }, ...tail] : []
}

/** Solo dígitos; al salir del campo se completa con ceros a la izquierda (serie 004, número 000123). */
const digits = (v: string) => v.replace(/\D/g, '')
const pad = (v: string, n: number) => (v ? v.padStart(n, '0').slice(-n) : v)

export default function NewContract() {
  const leave = useLeaveTab()
  const qc = useQueryClient()
  const { user } = useAuth()
  const stores = useStores()
  const agreements = useAgreements()
  const methods = usePaymentMethods()
  const employees = useEmployees()
  const locations = useLocations()

  const [storeId, setStoreId] = useState('')
  const [series, setSeries] = useState('')
  const [num, setNum] = useState('')
  const [date, setDate] = useState(isoDate)
  const [salesmanId, setSalesmanId] = useState(user ? String(user.id) : '')
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [agreementId, setAgreementId] = useState('')
  const [methodId, setMethodId] = useState('1')
  const [downpayment, setDownpayment] = useState('0')
  const [note, setNote] = useState('')
  const [refin, setRefin] = useState<Record<number, string>>({}) // crédito → monto a refinanciar
  const [minusOne, setMinusOne] = useState<Record<number, boolean>>({}) // crédito → su cuota en proceso va como 1.ª cuota
  const [lines, setLines] = useState<Line[]>([])
  const [nextKey, setNextKey] = useState(1)
  const [stockOpen, setStockOpen] = useState(false)
  // cómo se arma el cronograma: nº de cuotas, monto de cuota, o la cuota vigente de los créditos que se refinancian
  const [mode, setMode] = useState<'count' | 'amount' | 'current'>('count')
  const [count, setCount] = useState('12')
  const [each, setEach] = useState('')
  const [first, setFirst] = useState(() => addMonths(isoDate(), 1))
  const [edited, setEdited] = useState<Row[] | null>(null)

  const location = locations.data?.find((l) => l.store_id === Number(storeId))

  const refinanceable = useQuery({
    queryKey: ['refinanceable', customer?.id],
    queryFn: () => api<ApiList<Refinanceable>>(`/customers/${customer!.id}/refinanceable`).then((r) => r.data),
    enabled: !!customer,
  })

  const linesCents = lines.reduce((s, l) => s + cents(l.price) * (l.quantity || 0), 0)
  const refinCents = Object.values(refin).reduce((s, v) => s + cents(v), 0)
  const amountCents = linesCents + refinCents
  const remainingCents = amountCents - cents(downpayment)
  // Cuota vigente: lo que el socio ya paga cada mes por los créditos que se refinancian (sigue pagando lo mismo)
  const refinanced = (refinanceable.data ?? []).filter((r) => r.id in refin)
  const currentCents = refinanced.reduce((s, r) => s + cents(r.installment_amount ?? '0'), 0)
  const eachCents = mode === 'current' ? currentCents : cents(each)
  // Cuotas en proceso de los créditos que se refinancian: juntas forman la 1.ª cuota del nuevo contrato
  const fixedFirstCents = (refinanceable.data ?? []).reduce(
    (s, r) => s + (r.id in refin && minusOne[r.id] && r.next_installment_debt ? cents(r.next_installment_debt) : 0), 0)
  const restCents = remainingCents - fixedFirstCents
  const neededCount = eachCents > 0 && restCents > 0 ? Math.ceil(restCents / eachCents) + (fixedFirstCents > 0 ? 1 : 0) : 0
  const auto = useMemo(
    () => withFixedFirst(remainingCents, fixedFirstCents, first, (total, from) => (mode !== 'count'
      ? scheduleByAmount(total, eachCents, from)
      : schedule(total, Number(count) - (fixedFirstCents > 0 ? 1 : 0), from))),
    [mode, remainingCents, fixedFirstCents, eachCents, count, first],
  )
  const rows = edited ?? auto
  const rowsCents = rows.reduce((s, r) => s + cents(r.amount), 0)
  const datesOk = rows.every((r, i) => r.date && (i === 0 ? r.date >= date : r.date > rows[i - 1].date))

  function pickCustomer(c: Customer | null) {
    setCustomer(c)
    setRefin({})
    setMinusOne({})
    setAgreementId(c?.agreement_id ? String(c.agreement_id) : '')
  }

  // Desde Evaluación crediticia: socio, plazo y refinanciación ya elegidos (?dni=…&cuotas=…&refinanciar=1)
  const [sp, setSp] = useSearchParams()
  const fromEval = sp.get('dni')
  const refinAll = useRef(false)
  const busy = !!customer || lines.length > 0
  useEffect(() => {
    if (!fromEval) return
    const n = Number(sp.get('cuotas'))
    const all = sp.get('refinanciar') === '1'
    let alive = true
    const done = () => setSp({}, { replace: true })
    if (busy) { toast.info('Ya tienes un contrato a medio llenar', 'Termínalo o quita al socio y los productos antes de traer otra evaluación.'); done(); return }
    api<ApiList<Customer>>('/customers', { query: { q: fromEval } }).then((r) => {
      if (!alive) return
      const c = r.data.find((x) => x.dni === fromEval)
      if (c) {
        pickCustomer(c)
        refinAll.current = all
        if (n >= 1 && n <= MAX_INSTALLMENTS) { setMode('count'); setCount(String(n)) }
      } else toast.info('No se encontró al socio', 'Búscalo por nombre o DNI.')
      done()
    }).catch(() => { if (alive) { toast.info('No se pudo traer al socio', 'Búscalo por nombre o DNI.'); done() } })
    return () => { alive = false }
    // solo al llegar con un DNI nuevo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromEval])
  useEffect(() => {
    if (!refinAll.current || !refinanceable.data) return
    refinAll.current = false
    setRefin(Object.fromEntries(refinanceable.data.map((r) => [r.id, r.debt])))
  }, [refinanceable.data])

  function changeStore(v: string) {
    setStoreId(v)
    // Los equipos elegidos pertenecen a la tienda anterior
    setLines((ls) => ls.map((l) => (l.product.tracking_type === 'UNIT' ? { ...l, unitIds: [], quantity: 0 } : l)))
  }

  /** Lo elegido en la ventana de stock: se suma a la línea del mismo producto, si ya estaba. */
  function addPicks(picks: StockPick[]) {
    setLines((ls) => mergePicks(ls, picks, (p, i) => ({ ...newLine(nextKey + i, p.product), ...p })))
    setNextKey(nextKey + picks.length)
    setStockOpen(false)
  }

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const editRow = (i: number, patch: Partial<Row>) => setEdited(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)))

  // La animación espera a la respuesta; al confirmar se ve el sello un momento y recién se abre el crédito
  const afterStamp = useAfterStamp()
  const top = useRef<HTMLFormElement>(null)
  const save = useMutation({
    mutationFn: () => withMinTime(api<ApiResponse<Credit>>('/contracts', {
      method: 'POST',
      body: {
        store_id: Number(storeId), voucher_series: Number(series), voucher_num: Number(num),
        date, customer_id: customer!.id, agreement_id: Number(agreementId), paymentmethod_id: Number(methodId),
        salesman_id: salesmanId ? Number(salesmanId) : null, downpayment: fromCents(cents(downpayment)), note: note || null,
        refinance: Object.entries(refin).map(([id, amount]) => ({ credit_id: Number(id), amount: fromCents(cents(amount)) })),
        lines: lines.map(linePayload),
        installments: rows.map((r) => ({ date: r.date, amount: fromCents(cents(r.amount)) })),
      },
    })),
    onError: () => top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), // el motivo sale arriba
    onSuccess: (r) => {
      for (const k of ['credits', 'sales', 'stock', 'units', 'refinanceable']) qc.invalidateQueries({ queryKey: [k] })
      afterStamp(() => leave(`/creditos?ver=${r.data.id}`))
    },
  })

  const problems = [
    !customer && 'Elige el socio',
    amountCents <= 0 && 'Agrega productos o un crédito a refinanciar',
    lines.some((l) => l.quantity <= 0 || cents(l.price) <= 0) && 'Revisa cantidades y precios',
    remainingCents <= 0 && amountCents > 0 && 'La cuota inicial debe ser menor que el monto',
    rows.length > 0 && rowsCents !== remainingCents && `Las cuotas suman ${money(fromCents(rowsCents))} y deben sumar ${money(fromCents(remainingCents))}`,
    mode === 'amount' && remainingCents > 0 && eachCents <= 0 && 'Indica el monto de cada cuota',
    mode === 'current' && refinanced.length === 0 && 'Para usar la cuota vigente marca al menos un crédito a refinanciar',
    mode === 'current' && refinanced.length > 0 && currentCents <= 0 && 'Los créditos que se refinancian no tienen una cuota registrada',
    fixedFirstCents > 0 && restCents <= 0 && 'La cuota en proceso no puede ser todo el monto a financiar',
    fixedFirstCents > 0 && mode === 'count' && Number(count) < 2 && 'Con la cuota en proceso como 1.ª cuota hacen falta al menos 2 cuotas',
    mode !== 'count' && neededCount > MAX_INSTALLMENTS && `Con ese monto salen ${neededCount} cuotas; el máximo es ${MAX_INSTALLMENTS}`,
    !datesOk && 'Las fechas de las cuotas deben ir en orden y no ser anteriores al contrato',
  ].filter(Boolean) as string[]

  return (
    <form ref={top} onSubmit={(e: FormEvent) => { e.preventDefault(); if (!save.isPending && !save.isSuccess) save.mutate() }}>
      <PageHeader title="Registrar contrato"
        actions={<Link to="/creditos"><Button variant="secondary" type="button"><ArrowLeft size={16} /> Volver</Button></Link>} />
      <ErrorBox error={save.error} />

      <Section title="Contrato" tour="contrato-datos">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="Tienda *" className="lg:col-span-3">
            <Select required value={storeId} onChange={(e) => changeStore(e.target.value)}>
              <option value="">— Elegir —</option>
              {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Serie *">
            <Input inputMode="numeric" maxLength={3} required pattern="(?!0+$)[0-9]{1,3}" title="Serie de 3 dígitos, distinta de 000"
              value={series} onChange={(e) => setSeries(digits(e.target.value))} onBlur={() => setSeries((v) => pad(v, 3))} placeholder="000" />
          </Field>
          <Field label="Número *">
            <Input inputMode="numeric" maxLength={6} required pattern="(?!0+$)[0-9]{1,6}" title="Número de 6 dígitos, distinto de 000000"
              value={num} onChange={(e) => setNum(digits(e.target.value))} onBlur={() => setNum((v) => pad(v, 6))} placeholder="000000" />
          </Field>
          <Field label="Fecha *"><Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Vendedor" className="lg:col-span-2">
            <Select value={salesmanId} onChange={(e) => setSalesmanId(e.target.value)}>
              <option value="">— Sin vendedor —</option>
              {employees.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </Field>
          <Field label="Nota" className="sm:col-span-2 lg:col-span-4">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: serie del equipo, condiciones negociadas…" />
          </Field>
        </div>
      </Section>

      <Section title="Socio" tour="contrato-socio">
        {customer ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="sm:col-span-3 lg:col-span-4">
              <div className="flex items-start gap-2">
                <div>
                  <div className="font-medium">{customer.name}</div>
                  <div className="text-xs text-slate-500">
                    DNI {customer.dni || '—'} · Cód. modular {customer.codmod || '—'} · {customer.workcenter || 'sin centro de trabajo'}
                  </div>
                  {customer.address && <div className="text-xs text-slate-500">{customer.address}{customer.phone ? ` · ${customer.phone}` : ''}</div>}
                </div>
                <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100" title="Cambiar socio" onClick={() => pickCustomer(null)}><X size={16} /></button>
              </div>
            </div>
            <Field label="Convenio *">
              <Select required value={agreementId} onChange={(e) => setAgreementId(e.target.value)}>
                <option value="">— Elegir —</option>
                {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname} — {a.name}</option>)}
              </Select>
            </Field>
            <Field label="Forma de pago *">
              <Select required value={methodId} onChange={(e) => setMethodId(e.target.value)}>
                {methods.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </Select>
            </Field>
          </div>
        ) : <CustomerPicker onPick={pickCustomer} />}
      </Section>

      {customer && (
        <Section title="Refinanciación">
          {refinanceable.isPending ? <p className="text-sm text-slate-500">Buscando créditos con saldo…</p>
            : refinanceable.data?.length === 0 ? <p className="text-sm text-slate-500">El socio no tiene créditos con saldo para refinanciar.</p> : (
              <table className="rtable -mx-4 w-[calc(100%+2rem)] text-sm sm:mx-0 sm:w-full">
                <thead className="text-left text-xs uppercase text-slate-500">
                  <tr><th className="w-8" /><th className="py-1">Contrato</th><th>Fecha</th><th className="text-right">Monto</th><th className="text-right">Saldo</th><th className="pl-3">Cuota en proceso</th><th className="w-40 pl-3">A refinanciar</th></tr>
                </thead>
                <tbody>
                  {refinanceable.data?.map((r) => {
                    const on = r.id in refin
                    // La cuota que se está descontando este mes pasa a ser la 1.ª cuota del nuevo contrato
                    const next = r.next_installment_debt ? cents(r.next_installment_debt) : 0
                    const canMinus = next > 0 && next < cents(r.debt)
                    return (
                      <tr key={r.id} className="border-t border-slate-100">
                        <td className="rt-check"><input type="checkbox" className="size-4 accent-brand-600" aria-label={`Refinanciar ${r.description}`} checked={on} onChange={() => setRefin((x) => {
                          const n = { ...x }
                          if (on) delete n[r.id]; else n[r.id] = r.debt
                          return n
                        })} /></td>
                        <td className="rt-title py-1.5 font-medium sm:font-normal">{r.description}</td>
                        <td className="whitespace-nowrap px-2">{fmtDate(r.date)}</td>
                        <td className="whitespace-nowrap text-right tabular-nums max-sm:text-left">{money(r.amount)}</td>
                        <td className="whitespace-nowrap text-right font-medium tabular-nums max-sm:text-left">{money(r.debt)}</td>
                        <td className="rt-wide whitespace-nowrap pl-3 max-sm:whitespace-normal">
                          {canMinus ? (
                            <label className="flex items-center gap-1.5 text-xs text-slate-600" title="Esta cuota se está descontando este mes: va como 1.ª cuota del nuevo contrato y el resto se reparte después">
                              <input type="checkbox" className="accent-brand-600" checked={!!minusOne[r.id]} onChange={(e) => {
                                const minus = e.target.checked
                                setMinusOne((x) => ({ ...x, [r.id]: minus }))
                              }} />
                              1.ª cuota {money(r.next_installment_debt!)} ({fmtDate(r.next_installment_date!)})
                            </label>
                          ) : <span className="text-xs text-slate-400">—</span>}
                        </td>
                        <td className="rt-wide pl-3">
                          {on && <Input type="number" step="0.01" min="0.01" max={r.debt} value={refin[r.id]}
                            onChange={(e) => setRefin((x) => ({ ...x, [r.id]: e.target.value }))} />}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
        </Section>
      )}

      <section data-tour="contrato-productos" className="mb-4 rounded-xl border border-slate-200 bg-surface shadow-card">
        <div className="border-b border-slate-200 p-3">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Productos</h2>
          {location ? (
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-0 max-w-xl flex-1 basis-64">
                <ProductPicker inStockAt={location.id} onPick={(p) => {
                  setLines((ls) => [...ls, newLine(nextKey, p)])
                  setNextKey((k) => k + 1)
                }} />
              </div>
              <Button type="button" variant="secondary" className="max-sm:w-full" onClick={() => setStockOpen(true)}><Boxes size={16} /> Ver stock</Button>
              {stockOpen && <StockDialog locationId={location.id} place={location.name} doc="contrato" lines={lines} onAdd={addPicks} onClose={() => setStockOpen(false)} />}
            </div>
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
            {lines.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">Agrega los productos del contrato.</td></tr>}
          </tbody>
        </table>
        </div>
      </section>

      <Section title="Cronograma de pagos" tour="contrato-cuotas">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_1fr]">
          <div className="space-y-3">
            <dl className="space-y-1 text-sm">
              <Total label="Productos" value={linesCents} />
              <Total label="Refinanciado" value={refinCents} />
              <Total label="Monto del contrato" value={amountCents} strong />
            </dl>
            <Field label="Cuota inicial">
              <Input type="number" step="0.01" min="0" value={downpayment} onChange={(e) => setDownpayment(e.target.value)} />
            </Field>
            <dl className="text-sm"><Total label="A financiar" value={remainingCents} strong /></dl>
            <div className="grid grid-cols-3 rounded-md border border-slate-200 p-0.5 text-sm" role="radiogroup" aria-label="Calcular cuotas por">
              {([['count', 'Nº de cuotas', 'Repartir el monto en un número de cuotas'], ['amount', 'Monto de cuota', 'Indicar cuánto paga cada mes'],
                ['current', 'Cuota vigente', 'La cuota que ya paga por los créditos que se refinancian']] as const).map(([v, label, hint]) => (
                <button key={v} type="button" role="radio" aria-checked={mode === v} title={hint}
                  className={`rounded px-1 py-1 leading-tight ${mode === v ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                  onClick={() => { setMode(v); setEdited(null) }}>{label}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {mode === 'count' ? (
                <Field label="Nº de cuotas"><Input type="number" min={1} max={MAX_INSTALLMENTS} value={count} onChange={(e) => { setCount(e.target.value); setEdited(null) }} /></Field>
              ) : mode === 'current' ? (
                <Field label="Cuota vigente"><Input readOnly tabIndex={-1} className="bg-slate-50 tabular-nums" value={currentCents > 0 ? fromCents(currentCents) : ''} placeholder="Marca un crédito a refinanciar" /></Field>
              ) : (
                <Field label="Monto de cuota"><Input type="number" step="0.01" min="0.01" value={each} onChange={(e) => { setEach(e.target.value); setEdited(null) }} placeholder="0.00" /></Field>
              )}
              <Field label="1.ª cuota"><Input type="date" value={first} onChange={(e) => { setFirst(e.target.value); setEdited(null) }} /></Field>
            </div>
            {mode === 'current' && refinanced.length > 0 && (
              <p className="text-xs text-slate-500">
                Cuota de {refinanced.map((r) => `${r.contract} (${money(r.installment_amount ?? 0)})`).join(' + ')}
              </p>
            )}
            {mode !== 'count' && neededCount > 0 && neededCount <= MAX_INSTALLMENTS && remainingCents > 0 && (
              <p className="text-xs text-slate-500">
                {neededCount} {neededCount === 1 ? 'cuota' : 'cuotas'}
                {fixedFirstCents > 0 && <> · la 1.ª de {money(fromCents(fixedFirstCents))}</>}
                {restCents % eachCents !== 0 && <> · la última de {money(fromCents(restCents - eachCents * Math.floor(restCents / eachCents)))}</>}
              </p>
            )}
            {edited && (
              <Button type="button" variant="secondary" onClick={() => setEdited(null)}><RefreshCw size={14} /> {mode !== 'count' ? 'Recalcular cuotas' : 'Repartir en partes iguales'}</Button>
            )}
          </div>
          <div className="sm:max-h-96 sm:overflow-y-auto">
            {rows.length === 0 ? <p className="text-sm text-slate-500">El cronograma aparece cuando hay un monto a financiar.</p> : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface text-left text-xs uppercase text-slate-500">
                  <tr><th className="w-10 py-1">N.º</th><th>Vence</th><th className="w-32 sm:w-40">Monto</th></tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="py-1 tabular-nums text-slate-500">{i + 1}</td>
                      <td className="pr-2 sm:pr-3"><Input type="date" value={r.date} onChange={(e) => editRow(i, { date: e.target.value })} /></td>
                      <td><Input type="number" step="0.01" min="0.01" value={r.amount} onChange={(e) => editRow(i, { amount: e.target.value })} /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 font-medium">
                    <td colSpan={2} className="py-1.5 text-right">Suma de cuotas</td>
                    <td className={`pl-3 tabular-nums ${rowsCents === remainingCents ? 'text-emerald-700' : 'text-red-600'}`}>{money(fromCents(rowsCents))}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </div>
      </Section>

      <FormFooter problems={rows.length === 0 && problems.length === 0 ? ['Define el cronograma de cuotas'] : problems}
        busy={save.isPending} label="Registrar contrato" dirty={customer !== null || lines.length > 0}
        details={[
          ['Contrato', `${pad(series, 3) || '—'}-${pad(num, 6) || '—'}`],
          ['Socio', customer?.name ?? '—'],
          ['Cuotas', rows.length ? `${rows.length} · 1.ª ${fmtDate(rows[0].date)} de ${money(rows[0].amount)}` : '—'],
        ]}
        summary={amountCents > 0 && <>Monto <b className="ml-1 text-base tabular-nums">{money(fromCents(amountCents))}</b></>} />
      {(save.isPending || save.isSuccess) && (
        <RegisterProgress done={save.isSuccess} what="contrato" code={`${pad(series, 3)}-${pad(num, 6)}`} customer={customer?.name ?? ''}
          details={[money(fromCents(amountCents)), `${rows.length} ${rows.length === 1 ? 'cuota' : 'cuotas'}`]}
          saving="Guardando productos, stock y cronograma" opening="Abriendo el crédito…" />
      )}
    </form>
  )
}

function Section({ title, tour, children }: { title: string; tour?: string; children: React.ReactNode }) {
  return (
    <section data-tour={tour} className="mb-4 rounded-xl border border-slate-200 bg-surface shadow-card p-4">
      <h2 className="mb-3 text-sm font-semibold text-slate-700">{title}</h2>
      {children}
    </section>
  )
}

function Total({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'font-semibold' : 'text-slate-600'}`}>
      <dt>{label}</dt><dd className="tabular-nums">{money(fromCents(value))}</dd>
    </div>
  )
}
