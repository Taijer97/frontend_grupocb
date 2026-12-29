import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { CheckCircle2, Circle, FileSpreadsheet, Plus } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FilterEditor, HeaderFilter } from '../components/ColumnFilter'
import { ClearFilters, ColumnsMenu, FilterChips, GridFooter, GridScroll, GridToolbar, MobileSort, MoreMenu, SortIcon } from '../components/DataGrid'
import { defaultPrefs, isPhone, loadPrefs, opensOnTap, sortState, type GridPrefs } from '../lib/grid'
import { isActive, specParams, type FilterSpec, type FilterValues } from '../lib/columnFilters'
import { EmissionBadge } from '../components/EDocs'
import CreditDetail, { CreditStatusBadge } from '../components/CreditDetail'
import { Button, EmptyRow, ErrorBox, Modal, PageHeader, Select, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { useAgreements, useAllStores, usePaymentMethods } from '../lib/catalog'
import { EMISSION, useEmissionSummary } from '../lib/edocs'
import { downloadFile } from '../lib/download'
import { fmtDate, money } from '../lib/format'
import { toast } from '../lib/toast'
import type { ApiList, CreditSummary, EmissionState, Named } from '../lib/types'
import { UI, useCan } from '../lib/permissions'

/*
 * Créditos › Créditos, con la tabla del sistema anterior: las mismas columnas (unas visibles y otras para
 * mostrar desde «Columnas»), orden al tocar el encabezado, doble clic (o Enter) para ver el crédito e imprimirlo desde ahí,
 * 25–250 registros por página y Exportar a Excel. Columnas, orden y tamaño de página se recuerdan.
 */

type Col = {
  key: string
  label: string
  sort?: string
  align?: 'right' | 'center'
  visible: boolean
  width?: string
  cell: (c: CreditSummary) => ReactNode
}

const amount = (v: string | null | undefined) => (v === null || v === undefined ? '—' : money(v, ''))

function MethodTag({ name }: { name: string | null }) {
  if (!name) return <span className="text-slate-400">—</span>
  const up = name.toUpperCase()
  const cls = up.includes('PLANILLA') ? 'bg-amber-300 text-amber-950'
    : up.includes('OFICINA') ? 'bg-pink-600 text-white'
      : 'bg-slate-200 text-slate-700'
  return <span className={`inline-block rounded px-1.5 py-px text-[0.65625rem] font-semibold tracking-wide uppercase ${cls}`}>{name}</span>
}

const COLUMNS: Col[] = [
  { key: 'id', label: 'ID', sort: 'id', align: 'right', visible: true, width: 'w-16', cell: (c) => <span className="text-slate-500 tabular-nums">{c.id}</span> },
  { key: 'store', label: 'Tienda', sort: 'store_name', visible: false, cell: (c) => c.store_name },
  { key: 'contract', label: 'Contrato', sort: 'contract', visible: false, cell: (c) => <span className="font-mono text-xs">{c.contract}</span> },
  { key: 'dni', label: 'DNI', sort: 'cus_idn', visible: true, width: 'w-24', cell: (c) => <span className="tabular-nums">{c.cus_idn ?? '—'}</span> },
  { key: 'codmod', label: 'CODMOD', sort: 'cus_codmod', visible: false, cell: (c) => <span className="tabular-nums">{c.cus_codmod ?? '—'}</span> },
  {
    key: 'client', label: 'Cliente', sort: 'cus_name', visible: true, width: 'sm:w-full sm:min-w-44', // ocupa lo que dejan las demás: un nombre largo se corta y no empuja la tabla
    cell: (c) => <><span className="font-medium text-slate-800">{c.cus_name}</span><span className="ml-1.5 text-xs font-normal text-slate-400 sm:hidden">#{c.id}</span></>,
  },
  { key: 'emission', label: 'Comprobante', align: 'center', visible: true, cell: (c) => (c.emission ? <EmissionBadge state={c.emission} /> : null) },
  { key: 'method', label: 'Mod. pago', sort: 'paymentmethod', align: 'center', visible: true, cell: (c) => <MethodTag name={c.paymentmethod} /> },
  { key: 'agreement', label: 'Convenio', sort: 'agreement', align: 'center', visible: true, cell: (c) => <span className="block sm:mx-auto sm:max-w-24 sm:truncate" title={c.agreement ?? undefined}>{c.agreement ?? '—'}</span> },
  { key: 'installments', label: 'Nº cuotas', sort: 'num_installments', align: 'right', visible: false, cell: (c) => c.num_installments ?? '—' },
  { key: 'installment', label: 'Cuota', sort: 'installment_amount', align: 'right', visible: false, cell: (c) => amount(c.installment_amount) },
  { key: 'amount', label: 'Monto', sort: 'amount', align: 'right', visible: true, cell: (c) => amount(c.amount) },
  { key: 'downpayment', label: 'Pago inicial', sort: 'downpayment', align: 'right', visible: false, cell: (c) => amount(c.downpayment) },
  { key: 'paid_amount', label: 'Pagos', sort: 'paid_amount', align: 'right', visible: false, cell: (c) => amount(c.paid_amount) },
  { key: 'discounted', label: 'Descuentos', sort: 'discounted_amount', align: 'right', visible: false, cell: (c) => amount(c.discounted_amount) },
  {
    key: 'debt', label: 'Deuda', sort: 'debt', align: 'right', visible: true,
    cell: (c) => <span className={`font-medium ${c.overdue_count ? 'text-red-700' : ''}`}>{amount(c.debt)}</span>,
  },
  { key: 'ploans', label: 'Préstamos', align: 'right', visible: true, cell: (c) => (c.ploan_count > 0 ? <PLoanCell c={c} /> : null) },
  { key: 'date', label: 'Fecha', sort: 'date', visible: true, width: 'w-24', cell: (c) => <span className="tabular-nums">{fmtDate(c.date)}</span> },
  {
    key: 'paid', label: 'Pagado?', sort: 'paid', align: 'center', visible: true,
    cell: (c) => c.paid
      ? <CheckCircle2 size={17} className="mx-auto text-brand-600 max-sm:mx-0" aria-label="Sí" />
      : <Circle size={17} className="mx-auto text-slate-300 max-sm:mx-0" aria-label="No" />,
  },
  { key: 'status', label: 'Estado', visible: false, cell: (c) => <CreditStatusBadge status={c.status} overdue={c.overdue_count} /> },
  { key: 'salesman', label: 'Vendedor', sort: 'salesman', visible: false, cell: (c) => c.salesman ?? '—' },
  { key: 'add_time', label: 'Registro', sort: 'add_time', visible: false, cell: (c) => (c.add_time ? `${fmtDate(c.add_time)} ${c.add_time.slice(11, 16)}` : '—') },
  { key: 'add_by', label: 'Registrado por', sort: 'add_by', visible: false, cell: (c) => c.add_by ?? '—' },
]

const STATES = [
  { value: 'PENDING', label: 'Pendientes' },
  { value: 'OVERDUE', label: 'Con cuotas vencidas' },
  { value: 'PAID', label: 'Cancelados' },
]

/** Filtro de cada columna (parámetros de GET /credits). */
function filterSpecs(cat: { stores?: Named[]; agreements?: Named[]; methods?: Named[] }): Record<string, FilterSpec> {
  const opts = (l?: Named[], label: (n: Named) => string = (n) => n.name) => (l ?? []).map((n) => ({ value: String(n.id), label: label(n) }))
  const range = (p: string, integer = false): FilterSpec => ({ kind: 'range', min: `${p}_min`, max: `${p}_max`, integer })
  return {
    id: { kind: 'text', param: 'id', placeholder: 'ID exacto', numeric: true },
    store: { kind: 'list', param: 'store_id', options: opts(cat.stores) },
    contract: { kind: 'text', param: 'contract', placeholder: 'Ej.: 001-000120 o 120' },
    dni: { kind: 'text', param: 'cus_idn', numeric: true },
    codmod: { kind: 'text', param: 'cus_codmod', numeric: true },
    client: { kind: 'text', param: 'cus_name', placeholder: 'Nombre o apellidos…' },
    method: { kind: 'list', param: 'paymentmethod_id', options: opts(cat.methods) },
    agreement: { kind: 'list', param: 'agreement_id', options: opts(cat.agreements, (a) => `${a.shortname} — ${a.name}`) },
    installments: range('num_installments', true),
    installment: range('installment_amount'),
    amount: range('amount'),
    downpayment: range('downpayment'),
    paid_amount: range('paid_amount'),
    discounted: range('discounted_amount'),
    debt: range('debt'),
    date: { kind: 'dates', from: 'date_from', to: 'date_to' },
    paid: { kind: 'list', param: 'paid', options: [{ value: 'true', label: 'Sí' }, { value: 'false', label: 'No' }] },
    emission: { kind: 'list', param: 'emission', options: Object.entries(EMISSION).map(([value, s]) => ({ value, label: s.label })) },
    status: { kind: 'list', param: 'state', options: STATES },
    salesman: { kind: 'text', param: 'salesman' },
    add_time: { kind: 'dates', from: 'add_from', to: 'add_to' },
    add_by: { kind: 'text', param: 'add_by' },
  }
}

/** Al abrir la pantalla se ven solo los créditos pendientes (con saldo); «Todos los estados» muestra el resto. */
const DEFAULT_STATE = 'PENDING'
const PREFS_KEY = 'gnsis.credits.table'
const DEFAULT_PREFS = defaultPrefs(COLUMNS, 'cus_name')

export default function Credits() {
  const can = useCan()
  const stores = useAllStores() // todas las sedes, aunque el usuario trabaje en una tienda
  const agreements = useAgreements()
  const methods = usePaymentMethods()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  // Filtros de columna: parámetro de la API → valor
  const [colFilters, setColFilters] = useState<FilterValues>((): FilterValues => {
    const e = params.get('estado')
    return { state: e ?? DEFAULT_STATE }
  })
  const debouncedCols = useDebounced(colFilters)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [prefs, setPrefs] = useState(() => withNewColumn(withNewColumn(loadPrefs(PREFS_KEY, COLUMNS, DEFAULT_PREFS), 'ploans', 'debt'), 'emission', 'client'))
  const [selected, setSelected] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)
  const viewing = params.get('ver')

  useEffect(() => { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)) }, [prefs])

  const filters = { q, ...debouncedCols, sort: prefs.sort }
  const list = useQuery({
    queryKey: ['credits', filters, page, prefs.take],
    queryFn: () => api<ApiList<CreditSummary>>('/credits', { query: { ...filters, page, take: prefs.take } }),
    placeholderData: keepPreviousData,
  })
  const rows = list.data?.data ?? []
  const total = list.data?.total ?? 0
  const cols = COLUMNS.filter((c) => prefs.cols.includes(c.key))
  const specs = filterSpecs({ stores: stores.data, agreements: agreements.data, methods: methods.data })
  const activeCols = COLUMNS.filter((c) => specs[c.key] && isActive(specs[c.key], colFilters))
  const filtered = !!search || Object.entries(colFilters).some(([k, v]) => (v || '') !== (k === 'state' ? DEFAULT_STATE : '')) || !colFilters.state
  const setFilter = (patch: FilterValues) => { setColFilters((f) => ({ ...f, ...patch })); setPage(1) }
  const clearCol = (key: string) => setFilter(Object.fromEntries(specParams(specs[key]).map((p) => [p, ''])))

  const open = (id: number) => setParams({ ver: String(id) })
  const toggleSort = (key: string) => {
    setPrefs((p) => ({ ...p, sort: p.sort === key ? `-${key}` : key }))
    setPage(1)
  }
  const clearFilters = () => {
    setSearch(''); setColFilters({ state: DEFAULT_STATE }); setPage(1)
  }
  const exportExcel = async () => {
    setExporting(true)
    try {
      toast.success('Excel descargado', await downloadFile('/credits/export.xlsx', filters))
    } catch (e) {
      toast.error('No se pudo exportar', e instanceof Error ? e.message : undefined)
    } finally {
      setExporting(false)
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTableElement>) => {
    if (!rows.length) return
    const i = rows.findIndex((r) => r.id === selected)
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelected(rows[Math.min(rows.length - 1, i + 1)].id) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSelected(rows[Math.max(0, i - 1)].id) }
    else if (e.key === 'Enter' && selected) { e.preventDefault(); open(selected) }
  }

  return (
    <>
      <PageHeader title="Créditos"
        actions={can([UI.contrato], 'add') && <Link to="/creditos/contrato"><Button><Plus size={16} /> Registrar contrato</Button></Link>} />

      <GridToolbar fetching={list.isFetching} onRefresh={() => list.refetch()} search={search} onSearch={(v) => { setSearch(v); setPage(1) }}
        placeholder="Nº contrato / DNI / nombre / ID" active={activeCols.length} onFilters={() => setFiltersOpen(true)}
        columns={<ColumnsMenu columns={COLUMNS} prefs={prefs} setPrefs={setPrefs} defaults={DEFAULT_PREFS.cols} />}
        more={<MoreMenu items={[{ label: exporting ? 'Exportando…' : 'Exportar a Excel', icon: <FileSpreadsheet size={15} />, onClick: exportExcel, disabled: exporting || !total }]} />}>
        <div className="max-sm:hidden sm:w-48"><Select value={colFilters.state ?? ''} onChange={(e) => setFilter({ state: e.target.value })} aria-label="Estado">
          <option value="">Todos los estados</option>
          {STATES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select></div>
      </GridToolbar>

      <div className="flex flex-wrap items-center gap-x-3">
        <EmissionControl value={colFilters.emission} onPick={(s) => setFilter(s ? { emission: s, state: '' } : { emission: '', state: DEFAULT_STATE })} />
        {filtered && <ClearFilters onClick={clearFilters} />}
      </div>

      {/* El comprobante ya se ve arriba, y el estado también (en el celular su selector no aparece) */}
      <FilterChips columns={activeCols.filter((c) => c.key !== 'emission' && (c.key !== 'status' || isPhone()))} specs={specs} values={colFilters} onClear={clearCol} />

      <ErrorBox error={list.error} />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <GridScroll>
          <table className="rtable w-full text-[0.8125rem] outline-none" tabIndex={0} onKeyDown={onKey} aria-label="Créditos">
            <thead className="sticky top-0 z-[1] border-b border-slate-200 bg-slate-50 text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                {cols.map((c) => (
                  <th key={c.key} aria-label={c.label} aria-sort={sortState(prefs.sort, c.sort)}
                    className={`px-1.5 py-2 whitespace-nowrap 2xl:px-2.5 ${c.width ?? ''} ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'}`}>
                    <span className={`inline-flex items-center gap-0.5 ${c.align === 'right' ? 'flex-row-reverse' : ''}`}>
                      {c.sort ? (
                        <button type="button" onClick={() => toggleSort(c.sort!)}
                          className={`inline-flex items-center gap-0.5 uppercase hover:text-slate-800 ${prefs.sort.replace('-', '') === c.sort ? 'text-slate-800' : ''}`}>
                          {c.label}
                          <SortIcon dir={sortState(prefs.sort, c.sort)} />
                        </button>
                      ) : c.label}
                      {specs[c.key] && <HeaderFilter label={c.label} spec={specs[c.key]} values={colFilters} onChange={setFilter} />}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={list.isFetching ? 'opacity-60' : ''}>
              {rows.map((c) => (
                <tr key={c.id}
                  onClick={() => (opensOnTap() ? open(c.id) : setSelected(c.id))}
                  onDoubleClick={() => open(c.id)} title="Doble clic para ver el crédito"
                  aria-selected={selected === c.id}
                  className={`cursor-pointer border-t border-slate-100 select-none ${selected === c.id ? 'bg-brand-50 ring-1 ring-brand-500/40 ring-inset' : 'odd:bg-slate-50/40 hover:bg-slate-50'}`}>
                  {cols.map((col) => (
                    <td key={col.key}
                      className={`px-2.5 py-1.5 sm:px-1.5 sm:whitespace-nowrap 2xl:px-2.5 ${col.key === 'client' ? 'rt-title sm:max-w-0 sm:truncate' : col.key === 'id' ? 'rt-hide' : ''} ${col.align === 'right' ? 'text-right tabular-nums' : col.align === 'center' ? 'text-center' : ''}`}
                      title={col.key === 'client' ? c.cus_name : undefined}>
                      {col.cell(c)}
                    </td>
                  ))}
                </tr>
              ))}
              {list.data && rows.length === 0 && <EmptyRow cols={cols.length}>No hay créditos con esos filtros.</EmptyRow>}
              {list.isPending && <SkeletonRows cols={cols.length} />}
            </tbody>
          </table>
        </GridScroll>

        <GridFooter page={page} take={prefs.take} total={total} onPage={setPage}
          onTake={(n) => { setPrefs((p) => ({ ...p, take: n })); setPage(1) }} />
      </div>
      <Modal open={filtersOpen} title="Filtros y orden" onClose={() => setFiltersOpen(false)}
        footer={<>
          <Button variant="secondary" onClick={() => { setColFilters({}); setPage(1) }}>Quitar todos</Button>
          <Button onClick={() => setFiltersOpen(false)}>Ver {total.toLocaleString('es-PE')} crédito{total === 1 ? '' : 's'}</Button>
        </>}>
        <div className="space-y-3">
          <MobileSort columns={COLUMNS} sort={prefs.sort} onSort={(sort) => { setPrefs((p) => ({ ...p, sort })); setPage(1) }} />
          {COLUMNS.filter((c) => specs[c.key]).map((c) => (
            <div key={c.key}>
              <div className="mb-1 text-xs font-medium text-slate-700">{c.label}</div>
              <FilterEditor spec={specs[c.key]} values={colFilters} onChange={setFilter} />
            </div>
          ))}
        </div>
      </Modal>
      {viewing && <CreditDetail id={Number(viewing)} onClose={() => setParams({})} onOpen={(id) => setParams({ ver: String(id) })} />}
    </>
  )
}


/** Saldo de préstamos personales del socio (en rojo si tiene cuotas vencidas); vacío si no tiene. */
function PLoanCell({ c }: { c: CreditSummary }) {
  const late = c.ploan_overdue > 0
  return (
    <span className={`font-medium tabular-nums ${late ? 'text-red-700' : 'text-violet-700'}`}
      title={`${c.ploan_count} préstamo${c.ploan_count === 1 ? '' : 's'} personal${c.ploan_count === 1 ? '' : 'es'} vigente${c.ploan_count === 1 ? '' : 's'}, debe ${money(c.ploan_debt)}${late ? ` · ${c.ploan_overdue} cuota${c.ploan_overdue === 1 ? '' : 's'} vencida${c.ploan_overdue === 1 ? '' : 's'}` : ''}`}>
      {money(c.ploan_debt, '')}{c.ploan_count > 1 && <span className="ml-1 text-[0.625rem] font-normal">({c.ploan_count})</span>}
    </span>
  )
}

/** Control de emisión: cuántos contratos ya tienen comprobante y cuántos faltan. Al tocar uno se filtra la lista. */
function EmissionControl({ value, onPick }: { value?: string; onPick: (s: EmissionState | null) => void }) {
  const q = useEmissionSummary()
  if (!q.data?.states.length) return null
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label="Control de comprobantes">
      <span className="mr-1 text-slate-500 max-sm:w-full">Comprobantes{q.data.since && ` desde el ${fmtDate(q.data.since)}`}:</span>
      {q.data.states.filter((s) => s.count > 0 || s.state === value).map((s) => {
        const on = value === s.state
        return (
          <button key={s.state} type="button" aria-pressed={on} title={`${EMISSION[s.state].help}${Number(s.missing) > 0 ? ` Faltan ${money(s.missing)}.` : ''}`} onClick={() => onPick(on ? null : s.state)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 max-sm:py-2 ${on ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700' : 'border-slate-200 bg-surface text-slate-700 hover:bg-slate-50'}`}>
            {EMISSION[s.state].label} <b className="tabular-nums">{s.count.toLocaleString('es-PE')}</b>
          </button>
        )
      })}
    </div>
  )
}

/** Quien ya tenía columnas guardadas también ve una columna nueva (una sola vez; luego puede ocultarla). */
function withNewColumn(p: GridPrefs, key: string, after: string): GridPrefs {
  const mark = `gnsis.credits.table.${key}`
  if (localStorage.getItem(mark) || p.cols.includes(key)) return p
  localStorage.setItem(mark, '1')
  const cols = [...p.cols]
  const at = cols.indexOf(after)
  cols.splice(at >= 0 ? at + 1 : cols.length, 0, key)
  return { ...p, cols }
}
