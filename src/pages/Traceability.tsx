import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft, ArrowRightLeft, Barcode, CircleCheck, ExternalLink, MapPin, PackagePlus, ScanSearch, ShoppingBag, Trash2, Undo2, UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ErrorBox, Input, PageHeader, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate, fmtDateTime, money } from '../lib/format'

type UnitStatus = 'IN_STOCK' | 'SOLD' | 'DELETED'
interface TraceHit {
  unit_id: number; product_id: number; product_code: string; product_name: string
  identifiers: Record<string, string>; status: UnitStatus; location: string | null; customer: string | null; sale_date: string | null
}
interface TraceEvent {
  kind: 'PURCHASE' | 'TRANSFER' | 'SALE' | 'SALE_REMOVED' | 'DELETED'
  at: string | null; title: string; detail: string | null; by: string | null; location: string | null; amount: string | null; link: string | null
}
interface TraceOut extends TraceHit {
  purchase: { buy_id: number; date: string; supplier: string | null; voucher: string; cost: string | null; location: string | null } | null
  sale: { sale_id: number; credit_id: number | null; date: string; voucher: string; customer: string; customer_idn: string | null; store: string | null; price: string | null; salesman: string | null } | null
  events: TraceEvent[]
}

const STATUS: Record<UnitStatus, { label: string; cls: string }> = {
  IN_STOCK: { label: 'En stock', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300' },
  SOLD: { label: 'Vendido', cls: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300' },
  DELETED: { label: 'Eliminado', cls: 'bg-slate-100 text-slate-500 ring-slate-500/15' },
}
const EVENT: Record<TraceEvent['kind'], { icon: LucideIcon; cls: string }> = {
  PURCHASE: { icon: PackagePlus, cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  TRANSFER: { icon: ArrowRightLeft, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  SALE: { icon: ShoppingBag, cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300' },
  SALE_REMOVED: { icon: Undo2, cls: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' },
  DELETED: { icon: Trash2, cls: 'bg-slate-200 text-slate-600' },
}

const when = (at: string | null) => (!at ? '—' : at.length > 10 ? fmtDateTime(at) : fmtDate(at))

function StatusBadge({ s }: { s: UnitStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS[s].cls}`}>{STATUS[s].label}</span>
}

function Ids({ ids, hl }: { ids: Record<string, string>; hl?: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {Object.entries(ids).map(([k, v]) => (
        <span key={k} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs">
          <span className="text-slate-500">{k}</span>
          <span className={`font-mono font-medium ${hl && v.toLowerCase().includes(hl.toLowerCase()) ? 'text-amber-700 dark:text-amber-300' : 'text-slate-800'}`}>{v}</span>
        </span>
      ))}
    </div>
  )
}

/** Trazabilidad: buscar un equipo por serie, IMEI u otro identificador y ver por dónde pasó y a quién se vendió. */
export default function Traceability() {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = useDebounced(text.trim())
  const unitId = Number(params.get('u')) || null

  useEffect(() => {
    setParams((p) => { if (q) p.set('q', q); else p.delete('q'); return p }, { replace: true })
  }, [q, setParams])

  const hits = useQuery({
    queryKey: ['trace', q], enabled: q.length >= 3,
    queryFn: () => api<TraceHit[]>('/trace/units', { query: { q } }),
  })
  const open = (id: number | null) => setParams((p) => { if (id) p.set('u', String(id)); else p.delete('u'); return p })
  const only = hits.data?.length === 1 ? hits.data[0].unit_id : null
  const shown = unitId ?? only

  return (
    <>
      <PageHeader title="Trazabilidad de equipos" subtitle="Busca por serie, IMEI u otro identificador: compra, traslados, venta y cliente." />
      <div data-tour="rastreo" className="relative mb-4 max-w-2xl">
        <ScanSearch size={20} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
        <Input autoFocus value={text} onChange={(e) => { setText(e.target.value); open(null) }} aria-label="Serie, IMEI u otro identificador"
          placeholder="Escribe o escanea la serie o IMEI (mínimo 3 caracteres)…" className="h-12 pl-11 font-mono text-base" />
      </div>
      <ErrorBox error={hits.error} />

      {shown ? (
        <>
          {!only && <button type="button" onClick={() => open(null)} className="mb-3 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
            <ArrowLeft size={15} /> Volver a los resultados ({hits.data?.length ?? 0})</button>}
          <UnitDetail id={shown} hl={q} />
        </>
      ) : q.length < 3 ? (
        <Empty icon={Barcode} text="Ingresa al menos 3 caracteres de la serie o IMEI." />
      ) : hits.isPending ? (
        <p className="text-sm text-slate-500">Buscando…</p>
      ) : hits.data?.length === 0 ? (
        <Empty icon={ScanSearch} text={`No hay equipos con la serie o IMEI «${q}».`} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">{hits.data?.length} equipo(s) encontrados{hits.data?.length === 50 ? ' (se muestran los primeros 50)' : ''}</div>
          <ul className="divide-y divide-slate-100">
            {hits.data?.map((h) => (
              <li key={h.unit_id}>
                <button type="button" onClick={() => open(h.unit_id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-medium">{h.product_name} <span className="font-mono text-xs text-slate-500">{h.product_code}</span></div>
                    <div className="mt-1"><Ids ids={h.identifiers} hl={q} /></div>
                  </div>
                  <div className="text-right text-sm">
                    <StatusBadge s={h.status} />
                    <div className="mt-1 text-xs text-slate-500">
                      {h.status === 'SOLD' ? <>a <b className="font-medium text-slate-700">{h.customer}</b>{h.sale_date && ` · ${fmtDate(h.sale_date)}`}</> : h.location}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

function Empty({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-12 text-center text-sm text-slate-500">
      <Icon size={28} className="text-slate-400" /> {text}
    </div>
  )
}

function Card({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase"><Icon size={14} /> {title}</div>
      <div className="space-y-0.5 text-sm">{children}</div>
    </div>
  )
}

function UnitDetail({ id, hl }: { id: number; hl: string }) {
  const t = useQuery({ queryKey: ['trace-unit', id], queryFn: () => api<TraceOut>(`/trace/units/${id}`) })
  if (t.error) return <ErrorBox error={t.error} />
  const d = t.data
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>
  const saleLink = d.sale ? (d.sale.credit_id ? `/creditos?ver=${d.sale.credit_id}` : `/creditos/ventas?ver=${d.sale.sale_id}`) : null
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{d.product_name}</h2>
            <div className="font-mono text-xs text-slate-500">{d.product_code}</div>
          </div>
          <StatusBadge s={d.status} />
        </div>
        <div className="mt-3"><Ids ids={d.identifiers} hl={hl} /></div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Card icon={MapPin} title="Dónde está">
          {d.status === 'IN_STOCK' ? <><b className="font-semibold">{d.location}</b><div className="text-slate-500">Disponible para la venta</div></>
            : d.status === 'SOLD' ? <><b className="font-semibold">Con el cliente</b><div className="text-slate-500">Salió de {d.location ?? '—'}</div></>
              : <><b className="font-semibold">Eliminado</b><div className="text-slate-500">Última ubicación: {d.location ?? '—'}</div></>}
        </Card>
        <Card icon={PackagePlus} title="Compra">
          {d.purchase ? <>
            <b className="font-semibold">{d.purchase.supplier ?? 'Proveedor'}</b>
            <div className="text-slate-500">{d.purchase.voucher} · {fmtDate(d.purchase.date)}</div>
            <div className="text-slate-500">Costo {money(d.purchase.cost)} · ingresó a {d.purchase.location ?? '—'}</div>
          </> : <span className="text-slate-500">Sin datos de compra</span>}
        </Card>
        <Card icon={UserRound} title="Vendido a">
          {d.sale ? <>
            <b className="font-semibold">{d.sale.customer}</b>
            <div className="text-slate-500">{d.sale.customer_idn ? `DNI/RUC ${d.sale.customer_idn} · ` : ''}{fmtDate(d.sale.date)}</div>
            <div className="text-slate-500">{d.sale.voucher} · {money(d.sale.price)}{d.sale.store ? ` · ${d.sale.store}` : ''}</div>
            {d.sale.salesman && <div className="text-slate-500">Vendedor: {d.sale.salesman}</div>}
            {saleLink && <Link to={saleLink} className="mt-1 inline-flex items-center gap-1 text-brand-700 hover:underline">
              {d.sale.credit_id ? `Ver crédito #${d.sale.credit_id}` : `Ver venta #${d.sale.sale_id}`} <ExternalLink size={13} /></Link>}
          </> : <span className="text-slate-500">Aún no se vendió</span>}
        </Card>
      </div>

      <div className="rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
        <h3 className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Historial</h3>
        <ol className="relative space-y-4 border-l border-slate-200 pl-6">
          {d.events.map((e, i) => {
            const E = EVENT[e.kind]
            return (
              <li key={i} className="relative">
                <span className={`absolute top-0 -left-[2.3125rem] flex size-7 items-center justify-center rounded-full ring-4 ring-surface ${E.cls}`}><E.icon size={14} /></span>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <div className="font-medium">{e.title}</div>
                  <div className="text-xs text-slate-500 tabular-nums">{when(e.at)}</div>
                </div>
                {e.detail && <div className="text-sm text-slate-600">{e.detail}</div>}
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
                  {e.location && <span>{e.kind === 'SALE' ? 'Tienda' : 'Ubicación'}: {e.location}</span>}
                  {e.amount && <span>{e.kind === 'PURCHASE' ? 'Costo' : 'Precio'}: {money(e.amount)}</span>}
                  {e.by && <span>Por: {e.by}</span>}
                  {e.link && <Link to={e.link} className="text-brand-700 hover:underline">Ver</Link>}
                </div>
              </li>
            )
          })}
          {d.status === 'IN_STOCK' && (
            <li className="relative">
              <span className="absolute top-0 -left-[2.3125rem] flex size-7 items-center justify-center rounded-full bg-emerald-600 text-white ring-4 ring-surface"><CircleCheck size={14} /></span>
              <div className="font-medium">Hoy: en stock en {d.location}</div>
            </li>
          )}
        </ol>
      </div>
    </div>
  )
}
