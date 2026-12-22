import CountUp from '../components/CountUp'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowDownRight, ArrowUpRight, BarChart3, Minus, Table2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button, ErrorBox, Input, PageHeader, Select } from '../components/ui'
import { api } from '../lib/api'
import { useEmployees, useStores } from '../lib/catalog'
import { fmtDate, money } from '../lib/format'
import type { ApiResponse } from '../lib/types'

/*
 * Análisis de ventas: cuánto se vendió en el periodo, por sede (tienda) y por vendedor, y cómo va mes a mes.
 * Un solo color (una sola serie en cada gráfico); al tocar una barra se filtra por esa sede o vendedor.
 * Cada gráfico tiene su vista de tabla.
 */

type Row = { id: number | null; name: string; total: string; count: number }
type Analysis = {
  date_from: string; date_to: string; prev_from: string; prev_to: string
  granularity: 'day' | 'month'; last_sale_date: string | null
  kpis: { total: string; count: number; prev_total: string; prev_count: number }
  by_store: Row[]; by_salesman: Row[]
  by_period: { period: string; total: string; count: number }[]
}

// ---------- periodo ----------
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const PRESETS: { value: string; label: string; range: (t: Date) => [Date, Date] }[] = [
  { value: 'month', label: 'Este mes', range: (t) => [new Date(t.getFullYear(), t.getMonth(), 1), t] },
  { value: 'prev_month', label: 'Mes anterior', range: (t) => [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)] },
  { value: '3m', label: 'Últimos 3 meses', range: (t) => [new Date(t.getFullYear(), t.getMonth() - 2, 1), t] },
  { value: '12m', label: 'Últimos 12 meses', range: (t) => [new Date(t.getFullYear(), t.getMonth() - 11, 1), t] },
  { value: 'year', label: 'Este año', range: (t) => [new Date(t.getFullYear(), 0, 1), t] },
  { value: 'prev_year', label: 'Año anterior', range: (t) => [new Date(t.getFullYear() - 1, 0, 1), new Date(t.getFullYear() - 1, 11, 31)] },
]
const presetRange = (value: string, today = new Date()) => {
  const [a, b] = PRESETS.find((p) => p.value === value)!.range(today)
  return { from: iso(a), to: iso(b) }
}

// ---------- formatos ----------
/** S/ 1.25 M, S/ 340 K: para las puntas de las barras y el eje. */
function compact(v: number, sign = 'S/ ') {
  const a = Math.abs(v)
  if (a >= 1e6) return `${sign}${(v / 1e6).toLocaleString('es-PE', { maximumFractionDigits: a >= 1e7 ? 1 : 2 })} M`
  if (a >= 1e4) return `${sign}${Math.round(v / 1e3).toLocaleString('es-PE')} K`
  return `${sign}${Math.round(v).toLocaleString('es-PE')}`
}
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']
const periodLabel = (p: string, long = false) => {
  if (p.length === 7) {
    const [y, m] = p.split('-')
    return long ? `${MONTHS[Number(m) - 1]} ${y}` : `${MONTHS[Number(m) - 1]} ${y.slice(2)}`
  }
  return long ? fmtDate(p) : p.slice(8, 10)
}
const sumOf = (rows: { total: string }[]) => rows.reduce((s, r) => s + Number(r.total), 0)
const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toLocaleString('es-PE', { maximumFractionDigits: 1 })} %` : '—')

export default function SalesAnalytics() {
  const stores = useStores()
  const employees = useEmployees()
  const [preset, setPreset] = useState('12m')
  const [range, setRange] = useState(() => presetRange('12m'))
  const [type, setType] = useState('')
  const [storeId, setStoreId] = useState('')
  const [salesmanId, setSalesmanId] = useState('')

  const q = useQuery({
    queryKey: ['analytics-sales', range, type, storeId, salesmanId],
    queryFn: () => api<ApiResponse<Analysis>>('/analytics/sales', {
      query: { date_from: range.from, date_to: range.to, voucher_type: type, store_id: storeId, salesman_id: salesmanId },
    }).then((r) => r.data),
    placeholderData: keepPreviousData,
    enabled: Boolean(range.from && range.to && range.from <= range.to),
  })
  const d = q.data
  const total = Number(d?.kpis.total ?? 0)
  const count = d?.kpis.count ?? 0
  const prevTotal = Number(d?.kpis.prev_total ?? 0)
  const prevCount = d?.kpis.prev_count ?? 0
  const storeName = stores.data?.find((s) => String(s.id) === storeId)?.name
  const salesmanName = employees.data?.find((e) => String(e.id) === salesmanId)?.name
    ?? d?.by_salesman.find((s) => String(s.id) === salesmanId)?.name

  const choosePreset = (v: string) => {
    setPreset(v)
    if (v !== 'custom') setRange(presetRange(v))
  }
  // Sin ventas en el periodo pero sí antes (p. ej. una copia de la base de otra fecha): ofrecer ir a la última venta.
  const showLast = d && count === 0 && d.last_sale_date && d.last_sale_date < range.from
  const goToLast = () => {
    if (!d?.last_sale_date) return
    const last = new Date(`${d.last_sale_date}T12:00:00`)
    setPreset('custom')
    setRange({ from: iso(new Date(last.getFullYear(), last.getMonth() - 11, 1)), to: d.last_sale_date })
  }

  return (
    <>
      <PageHeader title="Análisis de ventas"
        subtitle={d ? `Del ${fmtDate(d.date_from)} al ${fmtDate(d.date_to)} · comparado con el ${fmtDate(d.prev_from)} al ${fmtDate(d.prev_to)}` : undefined} />

      {/* Filtros: una fila arriba de los gráficos */}
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <div className="flex gap-1.5 sm:col-span-2 lg:col-span-1">
          <Select value={preset} onChange={(e) => choosePreset(e.target.value)} aria-label="Periodo">
            {PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            <option value="custom">Personalizado…</option>
          </Select>
        </div>
        <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo de venta">
          <option value="">Todas las ventas</option>
          <option value="C">Contratos (crédito)</option>
          <option value="TI">Boletas y facturas</option>
        </Select>
        <Select value={storeId} onChange={(e) => setStoreId(e.target.value)} aria-label="Sede">
          <option value="">Todas las sedes</option>
          {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <Select value={salesmanId} onChange={(e) => setSalesmanId(e.target.value)} aria-label="Vendedor">
          <option value="">Todos los vendedores</option>
          {salesmanId && !employees.data?.some((e) => String(e.id) === salesmanId) && <option value={salesmanId}>{salesmanName}</option>}
          {employees.data?.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </Select>
        {(storeId || salesmanId || type) && (
          <Button variant="ghost" className="max-sm:col-span-2" onClick={() => { setStoreId(''); setSalesmanId(''); setType('') }}><X size={15} /> Quitar filtros</Button>
        )}
      </div>
      {preset === 'custom' && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          Desde <Input type="date" className="!w-auto" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} aria-label="Desde" />
          hasta <Input type="date" className="!w-auto" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} aria-label="Hasta" />
          {range.from > range.to && <span className="text-red-600">La fecha «desde» es posterior a «hasta».</span>}
        </div>
      )}

      <ErrorBox error={q.error} />
      {showLast && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-surface px-4 py-3 text-sm text-slate-600">
          No hay ventas en este periodo. La última venta registrada es del <b className="text-slate-800">{fmtDate(d.last_sale_date!)}</b>.
          <Button variant="secondary" onClick={goToLast}>Ver los 12 meses hasta esa fecha</Button>
        </div>
      )}

      <div className={`space-y-4 transition-opacity ${q.isFetching ? 'opacity-60' : ''}`}>
        <div className="stat-grid grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Kpi label="Total vendido" value={money(total)} now={total} prev={prevTotal} prevText={money(prevTotal)} loading={!d} />
          <Kpi label="Número de ventas" value={count.toLocaleString('es-PE')} now={count} prev={prevCount} prevText={prevCount.toLocaleString('es-PE')} loading={!d} />
          <Kpi label="Venta promedio" value={money(count ? total / count : 0)} now={count ? total / count : 0} prev={prevCount ? prevTotal / prevCount : 0}
            prevText={money(prevCount ? prevTotal / prevCount : 0)} loading={!d} />
        </div>

        <Card title={d?.granularity === 'day' ? 'Ventas por día' : 'Ventas por mes'}
          table={d && <PeriodTable rows={d.by_period} total={total} />}>
          {d && <ColumnChart rows={d.by_period} />}
        </Card>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card title="Ventas por sede" hint={storeName ? undefined : 'Toca una sede para ver solo sus ventas'}
            badge={storeName && <FilterTag label={storeName} onClear={() => setStoreId('')} />}
            table={d && <RankTable rows={d.by_store} what="Sede" />}>
            {d && <BarList rows={d.by_store} empty="Sin ventas en el periodo."
              selected={storeId} onPick={(id) => setStoreId(storeId === String(id) ? '' : String(id))} />}
          </Card>
          <Card title="Ventas por vendedor" hint={salesmanName ? undefined : 'Toca un vendedor para ver solo sus ventas'}
            badge={salesmanName && <FilterTag label={salesmanName} onClear={() => setSalesmanId('')} />}
            table={d && <RankTable rows={d.by_salesman} what="Vendedor" />}>
            {d && <BarList rows={d.by_salesman} limit={12} empty="Sin ventas en el periodo."
              selected={salesmanId} onPick={(id) => setSalesmanId(salesmanId === String(id) ? '' : String(id))} />}
          </Card>
        </div>
      </div>
    </>
  )
}

// ---------- piezas ----------
function Kpi({ label, value, now, prev, prevText, loading }: { label: string; value: string; now: number; prev: number; prevText: string; loading: boolean }) {
  const diff = prev ? (now - prev) / prev : null
  const up = diff !== null && diff > 0.0005
  const down = diff !== null && diff < -0.0005
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus
  return (
    <div className="rounded-xl border border-slate-200 bg-surface px-4 py-3 shadow-card">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold sm:text-2xl tracking-tight text-slate-900 tabular-nums">{loading ? '—' : <CountUp text={value} />}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
        {!loading && diff !== null && (
          <span className={`inline-flex items-center gap-0.5 font-medium ${up ? 'text-brand-700' : down ? 'text-red-600' : 'text-slate-600'}`}>
            <Icon size={14} aria-hidden />{up ? '+' : ''}{(diff * 100).toLocaleString('es-PE', { maximumFractionDigits: 1 })} %
          </span>
        )}
        {!loading && <span>periodo anterior: {prevText}</span>}
      </div>
    </div>
  )
}

function FilterTag({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex max-w-60 items-center gap-1 rounded-full bg-brand-50 py-0.5 pr-1 pl-2.5 text-xs text-brand-700 ring-1 ring-brand-600/20 ring-inset">
      <span className="truncate">{label}</span>
      <button type="button" onClick={onClear} aria-label={`Quitar ${label}`} className="rounded-full p-0.5 hover:bg-brand-600/15"><X size={12} /></button>
    </span>
  )
}

/** Tarjeta con título y cambio entre gráfico y tabla. */
function Card({ title, hint, badge, table, children }: { title: string; hint?: string; badge?: ReactNode; table?: ReactNode; children: ReactNode }) {
  const [asTable, setAsTable] = useState(false)
  return (
    <section className="rounded-xl border border-slate-200 bg-surface shadow-card">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5">
        <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
        {badge}
        {hint && <span className="hidden text-xs text-slate-400 2xl:inline">{hint}</span>}
        <div className="ml-auto flex rounded-lg bg-slate-100 p-0.5 text-xs" role="group" aria-label="Vista">
          <button type="button" aria-pressed={!asTable} onClick={() => setAsTable(false)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 max-sm:py-2 ${!asTable ? 'bg-surface font-medium text-slate-800 shadow-xs' : 'text-slate-500'}`}>
            <BarChart3 size={13} /> Gráfico
          </button>
          <button type="button" aria-pressed={asTable} onClick={() => setAsTable(true)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 max-sm:py-2 ${asTable ? 'bg-surface font-medium text-slate-800 shadow-xs' : 'text-slate-500'}`}>
            <Table2 size={13} /> Tabla
          </button>
        </div>
      </header>
      <div className="p-4">{asTable ? table : children}</div>
    </section>
  )
}

/** Tooltip que sigue al puntero dentro de su contenedor. */
type Tip = { x: number; y: number; content: ReactNode } | null
function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null
  return (
    <div role="tooltip" style={{ left: tip.x, top: tip.y }}
      className="pointer-events-none absolute z-10 w-max max-w-72 min-w-40 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg border border-slate-200 bg-surface px-3 py-2 text-xs shadow-xl">
      {tip.content}
    </div>
  )
}
const TipLine = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-4"><span className="text-slate-500">{k}</span><span className="font-medium whitespace-nowrap text-slate-800 tabular-nums">{v}</span></div>
)

/** Barras horizontales ordenadas de mayor a menor, con el monto en la punta. */
function BarList({ rows, limit, empty, selected, onPick }: {
  rows: Row[]; limit?: number; empty: string; selected: string; onPick: (id: number) => void
}) {
  const total = sumOf(rows)
  const [all, setAll] = useState(false)
  const [tip, setTip] = useState<Tip>(null)
  if (!rows.length) return <p className="py-6 text-center text-sm text-slate-500">{empty}</p>
  const shown = limit && !all && rows.length > limit + 1 ? rows.slice(0, limit) : rows
  const rest = rows.slice(shown.length)
  const items: (Row & { other?: boolean })[] = rest.length
    ? [...shown, { id: null, name: `Otros ${rest.length}`, total: String(rest.reduce((s, r) => s + Number(r.total), 0)), count: rest.reduce((s, r) => s + r.count, 0), other: true }]
    : shown
  const max = Math.max(...items.map((r) => Number(r.total)), 1)
  return (
    <div className="relative" onMouseLeave={() => setTip(null)}>
      <ul className="space-y-0.5">
        {items.map((r) => {
          const v = Number(r.total)
          const active = selected && String(r.id) === selected
          const dim = selected && !active
          return (
            <li key={r.other ? 'other' : r.id}>
              <button type="button" disabled={r.other}
                onClick={() => r.id !== null && onPick(r.id)}
                onMouseMove={(e) => {
                  const box = e.currentTarget.closest('.relative')!.getBoundingClientRect()
                  setTip({
                    x: e.clientX - box.left, y: e.clientY - box.top,
                    content: <>
                      <div className="mb-1 font-semibold text-slate-800">{r.name}</div>
                      <TipLine k="Vendido" v={money(v)} />
                      <TipLine k="Ventas" v={r.count.toLocaleString('es-PE')} />
                      <TipLine k="Del total" v={pct(v, total)} />
                    </>,
                  })
                }}
                aria-label={`${r.name}: ${money(v)}, ${r.count} ventas`}
                className={`grid w-full grid-cols-[minmax(7rem,44%)_1fr] items-center gap-3 rounded-md px-1.5 py-1 text-left text-[13px] max-sm:py-2 hover:bg-slate-50 disabled:cursor-default ${dim ? 'opacity-45' : ''}`}>
                <span className={`truncate ${active ? 'font-semibold text-slate-900' : 'text-slate-700'}`} title={r.name}>{r.name}</span>
                <span className="flex items-center gap-2">
                  <span className={`h-3.5 rounded-r-[4px] ${r.other ? 'bg-slate-300' : 'bg-chart-1'}`} style={{ width: `${Math.max(0.5, (v / max) * 78)}%` }} />
                  <span className="shrink-0 text-xs font-medium whitespace-nowrap text-slate-700 tabular-nums">{compact(v)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {limit && rows.length > limit + 1 && (
        <button type="button" className="mt-2 text-xs text-brand-700 hover:underline" onClick={() => setAll((a) => !a)}>
          {all ? `Ver solo los ${limit} primeros` : `Ver los ${rows.length}`}
        </button>
      )}
      <Tooltip tip={tip} />
    </div>
  )
}

/** Columnas por mes o por día, con eje de montos y tooltip. */
function ColumnChart({ rows }: { rows: { period: string; total: string; count: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 960, H = 240, L = 64, R = 8, T = 12, B = 26
  const vals = rows.map((r) => Number(r.total))
  const max = Math.max(...vals, 0)
  // ticks "redondos": 1, 2 o 5 × 10^n
  const raw = max / 4 || 1
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw)!
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  const pw = W - L - R, ph = H - T - B
  const band = pw / Math.max(rows.length, 1)
  const bw = Math.min(24, band - 2)
  const y = (v: number) => T + ph - (v / top) * ph
  const every = Math.ceil(rows.length / 14) // etiquetas del eje sin amontonarse
  const h = hover !== null ? rows[hover] : null
  return (
    <div className="max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4"><div className="relative max-sm:min-w-[600px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Ventas por periodo" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-slate-200" strokeWidth={1} />
            <text x={L - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">{compact(t, '')}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const v = Number(r.total)
          const cx = L + band * i + band / 2
          const hgt = Math.max(0, y(0) - y(v))
          const rad = Math.min(4, hgt, bw / 2)
          const x0 = cx - bw / 2, y0 = y(v)
          return (
            <g key={r.period}>
              {hgt > 0 && (
                <path className="fill-chart-1" opacity={hover === null || hover === i ? 1 : 0.45}
                  d={`M${x0},${y(0)} V${y0 + rad} Q${x0},${y0} ${x0 + rad},${y0} H${x0 + bw - rad} Q${x0 + bw},${y0} ${x0 + bw},${y0 + rad} V${y(0)} Z`} />
              )}
              {i % every === 0 && (
                <text x={cx} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[11px]">{periodLabel(r.period)}</text>
              )}
              {/* zona de hover más grande que la columna */}
              <rect x={L + band * i} y={T} width={band} height={ph} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          )
        })}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="stroke-slate-300" strokeWidth={1} />
      </svg>
      {h && hover !== null && (
        <div role="tooltip" style={{ left: `${((L + band * hover + band / 2) / W) * 100}%`, top: `${(y(Number(h.total)) / H) * 100}%` }}
          className="pointer-events-none absolute z-10 w-max max-w-72 min-w-40 -translate-x-1/2 -translate-y-[calc(100%+8px)] rounded-lg border border-slate-200 bg-surface px-3 py-2 text-xs shadow-xl">
          <div className="mb-1 font-semibold text-slate-800 capitalize">{periodLabel(h.period, true)}</div>
          <TipLine k="Vendido" v={money(h.total)} />
          <TipLine k="Ventas" v={h.count.toLocaleString('es-PE')} />
        </div>
      )}
    </div></div>
  )
}

function RankTable({ rows, what }: { rows: Row[]; what: string }) {
  const total = sumOf(rows)
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-[13px]">
        <thead className="sticky top-0 bg-surface text-left text-[11px] font-semibold tracking-wide whitespace-nowrap text-slate-500 uppercase">
          <tr><th className="py-1.5 pr-2">#</th><th className="py-1.5 pr-2">{what}</th><th className="py-1.5 pr-2 text-right">Ventas</th>
            <th className="py-1.5 pr-2 text-right">Vendido</th><th className="py-1.5 text-right">Del total</th></tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? 'none'} className="border-t border-slate-100">
              <td className="py-1.5 pr-2 text-slate-400 tabular-nums">{i + 1}</td>
              <td className="py-1.5 pr-2">{r.name}</td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{r.count.toLocaleString('es-PE')}</td>
              <td className="py-1.5 pr-2 text-right font-medium tabular-nums whitespace-nowrap">{money(r.total)}</td>
              <td className="py-1.5 text-right text-slate-500 tabular-nums">{pct(Number(r.total), total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PeriodTable({ rows, total }: { rows: { period: string; total: string; count: number }[]; total: number }) {
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-[13px]">
        <thead className="sticky top-0 bg-surface text-left text-[11px] font-semibold tracking-wide whitespace-nowrap text-slate-500 uppercase">
          <tr><th className="py-1.5 pr-2">Periodo</th><th className="py-1.5 pr-2 text-right">Ventas</th>
            <th className="py-1.5 pr-2 text-right">Vendido</th><th className="py-1.5 text-right">Del total</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.period} className="border-t border-slate-100">
              <td className="py-1.5 pr-2 capitalize">{periodLabel(r.period, true)}</td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{r.count.toLocaleString('es-PE')}</td>
              <td className="py-1.5 pr-2 text-right font-medium tabular-nums whitespace-nowrap">{money(r.total)}</td>
              <td className="py-1.5 text-right text-slate-500 tabular-nums">{pct(Number(r.total), total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
