import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { FileSpreadsheet, FileText, Receipt } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FilterEditor, HeaderFilter } from '../components/ColumnFilter'
import { SaleEDocs } from '../components/EDocs'
import { StatusBadge } from '../components/EDocNote'
import { DueBadge, SaleQuotas } from '../components/SaleQuotas'
import { SaleLines } from '../components/CreditDetail'
import { ClearFilters, ColumnsMenu, FilterChips, GridFooter, GridScroll, GridToolbar, MobileSort, MoreMenu, SortIcon } from '../components/DataGrid'
import { defaultPrefs, isPhone, loadPrefs, opensOnTap, sortState } from '../lib/grid'
import { Button, EmptyRow, ErrorBox, Modal, PageHeader, Select, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { useEmployees, usePaymentMethods, useStores } from '../lib/catalog'
import { isActive, specParams, type FilterSpec, type FilterValues } from '../lib/columnFilters'
import { downloadFile } from '../lib/download'
import { fmtDate, htmlToText, money } from '../lib/format'
import { toast } from '../lib/toast'
import type { ApiList, ApiResponse, Named, Sale, SaleSummary } from '../lib/types'
import { UI, useCan } from '../lib/permissions'

/*
 * Créditos › Ventas, con la misma tabla que Créditos: columnas para mostrar u ocultar, orden al tocar el
 * encabezado, un filtro en cada columna, 25–250 registros por página y Exportar a Excel.
 */

type Col = { key: string; label: string; sort?: string; align?: 'right' | 'center'; visible: boolean; width?: string; cell: (s: SaleSummary) => ReactNode }

const TYPE_LABEL: Record<string, string> = { C: 'Contrato', T: 'Boleta', I: 'Factura' }
const TYPE_STYLE: Record<string, string> = {
  C: 'bg-sky-100 text-sky-800', T: 'bg-brand-100 text-brand-800', I: 'bg-violet-100 text-violet-800',
}
const amount = (v: string | null | undefined) => (v === null || v === undefined ? '—' : money(v, ''))

const COLUMNS: Col[] = [
  { key: 'id', label: 'ID', sort: 'id', align: 'right', visible: true, width: 'w-16', cell: (s) => <span className="text-slate-500 tabular-nums">{s.id}</span> },
  { key: 'date', label: 'Fecha', sort: 'date', visible: true, width: 'w-24', cell: (s) => <span className="tabular-nums">{fmtDate(s.date)}</span> },
  {
    key: 'type', label: 'Tipo', sort: 'voucher_type', align: 'center', visible: true,
    cell: (s) => <span className={`inline-block rounded px-1.5 py-px text-[0.65625rem] font-semibold tracking-wide uppercase ${TYPE_STYLE[s.voucher_type] ?? ''}`}>{TYPE_LABEL[s.voucher_type] ?? s.voucher_type}</span>,
  },
  { key: 'number', label: 'Comprobante', sort: 'number', visible: true, cell: (s) => <span className="inline-flex items-center gap-1.5"><span className="font-mono text-xs">{s.number}</span>{s.edoc_status && s.edoc_status !== 'ACEPTADO' && <StatusBadge status={s.edoc_status} />}{s.edoc_voided && <span title="Anulado con nota de crédito o dado de baja" className="rounded bg-slate-200 px-1.5 py-px text-[0.6875rem] font-semibold text-slate-700">Anulada</span>}<DueBadge amount={s.due_amount} date={s.due_date} /></span> },
  { key: 'idn', label: 'DNI/RUC', sort: 'cus_idn', visible: true, width: 'w-28', cell: (s) => <span className="tabular-nums">{s.cus_idn || '—'}</span> },
  {
    key: 'client', label: 'Cliente', sort: 'cus_name', visible: true, width: 'sm:w-full sm:min-w-44',
    cell: (s) => <><span className="font-medium text-slate-800">{s.cus_name}</span><span className="ml-1.5 text-xs font-normal text-slate-400 sm:hidden">{s.number}</span></>,
  },
  { key: 'store', label: 'Tienda', sort: 'store_name', visible: true, cell: (s) => s.store_name },
  { key: 'method', label: 'Forma de pago', sort: 'paymentmethod', visible: true, cell: (s) => s.paymentmethod ?? '—' },
  { key: 'subtotal', label: 'Subtotal', sort: 'subtotal', align: 'right', visible: false, cell: (s) => amount(s.subtotal) },
  { key: 'charge', label: 'Recargo', sort: 'charge', align: 'right', visible: false, cell: (s) => amount(s.charge) },
  { key: 'discount', label: 'Descuento', sort: 'discount', align: 'right', visible: false, cell: (s) => amount(s.discount) },
  { key: 'total', label: 'Total', sort: 'total', align: 'right', visible: true, cell: (s) => <span className="font-medium">{amount(s.total)}</span> },
  { key: 'paid_amount', label: 'Cobrado', sort: 'paid_amount', align: 'right', visible: false, cell: (s) => amount(s.paid_amount) },
  { key: 'due', label: 'Por cobrar', visible: false, cell: (s) => (s.due_date ? <DueBadge amount={s.due_amount} date={s.due_date} /> : '—') },
  {
    key: 'credit', label: 'Crédito', sort: 'credit_id', align: 'right', visible: false,
    cell: (s) => (s.credit_id
      ? <Link className="text-brand-700 hover:underline" to={`/creditos?ver=${s.credit_id}`} onClick={(e) => e.stopPropagation()}>#{s.credit_id}</Link>
      : '—'),
  },
  { key: 'salesman', label: 'Vendedor', sort: 'salesman', visible: false, cell: (s) => s.salesman ?? '—' },
  { key: 'add_time', label: 'Registro', sort: 'add_time', visible: false, cell: (s) => (s.add_time ? `${fmtDate(s.add_time)} ${s.add_time.slice(11, 16)}` : '—') },
  { key: 'add_by', label: 'Registrado por', sort: 'add_by', visible: false, cell: (s) => s.add_by ?? '—' },
]

const TYPES = [
  { value: 'TI', label: 'Boletas y facturas' },
  { value: 'T', label: 'Boletas' },
  { value: 'I', label: 'Facturas' },
  { value: 'C', label: 'Contratos (crédito)' },
]

/** Filtro de cada columna (parámetros de GET /sales). */
function filterSpecs(cat: { stores?: Named[]; methods?: Named[]; employees?: Named[] }): Record<string, FilterSpec> {
  const opts = (l?: Named[]) => (l ?? []).map((n) => ({ value: String(n.id), label: n.name }))
  const range = (p: string): FilterSpec => ({ kind: 'range', min: `${p}_min`, max: `${p}_max` })
  return {
    id: { kind: 'text', param: 'id', placeholder: 'ID exacto', numeric: true },
    date: { kind: 'dates', from: 'date_from', to: 'date_to' },
    type: { kind: 'list', param: 'voucher_type', options: TYPES },
    number: { kind: 'text', param: 'number', placeholder: 'Ej.: 001-001405 o 1405' },
    idn: { kind: 'text', param: 'cus_idn', numeric: true },
    client: { kind: 'text', param: 'cus_name', placeholder: 'Nombre o razón social…' },
    store: { kind: 'list', param: 'store_id', options: opts(cat.stores) },
    method: { kind: 'list', param: 'paymentmethod_id', options: opts(cat.methods) },
    subtotal: range('subtotal'),
    charge: range('charge'),
    discount: range('discount'),
    total: range('total'),
    paid_amount: range('paid_amount'),
    due: { kind: 'list', param: 'due', options: [{ value: 'PENDIENTE', label: 'Facturas por cobrar' }, { value: 'VENCIDA', label: 'Con cuotas vencidas' }] },
    credit: { kind: 'text', param: 'credit_id', placeholder: 'ID del crédito', numeric: true },
    salesman: { kind: 'list', param: 'salesman_id', options: opts(cat.employees) },
    add_time: { kind: 'dates', from: 'add_from', to: 'add_to' },
    add_by: { kind: 'text', param: 'add_by' },
  }
}

const PREFS_KEY = 'gnsis.sales.table'
const DEFAULT_PREFS = defaultPrefs(COLUMNS, '-date')
// Como el sistema anterior: los contratos se ven en Créditos (el filtro de «Tipo» se puede quitar).
const DEFAULT_FILTERS: FilterValues = { voucher_type: 'TI' }

export default function Sales() {
  const can = useCan()
  const stores = useStores()
  const methods = usePaymentMethods()
  const employees = useEmployees()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [colFilters, setColFilters] = useState<FilterValues>(DEFAULT_FILTERS)
  const debouncedCols = useDebounced(colFilters)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [prefs, setPrefs] = useState(() => loadPrefs(PREFS_KEY, COLUMNS, DEFAULT_PREFS))
  const [selected, setSelected] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)
  const viewing = params.get('ver') ? Number(params.get('ver')) : null
  const open = (id: number) => setParams({ ver: String(id) })

  useEffect(() => { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)) }, [prefs])

  const filters = { q, ...debouncedCols, sort: prefs.sort }
  const list = useQuery({
    queryKey: ['sales', filters, page, prefs.take],
    queryFn: () => api<ApiList<SaleSummary>>('/sales', { query: { ...filters, page, take: prefs.take } }),
    placeholderData: keepPreviousData,
  })
  const rows = list.data?.data ?? []
  const total = list.data?.total ?? 0
  const cols = COLUMNS.filter((c) => prefs.cols.includes(c.key))
  const specs = filterSpecs({ stores: stores.data, methods: methods.data, employees: employees.data })
  const activeCols = COLUMNS.filter((c) => specs[c.key] && isActive(specs[c.key], colFilters))
  const setFilter = (patch: FilterValues) => { setColFilters((f) => ({ ...f, ...patch })); setPage(1) }
  const clearCol = (key: string) => setFilter(Object.fromEntries(specParams(specs[key]).map((p) => [p, ''])))
  const clearFilters = () => { setSearch(''); setColFilters(DEFAULT_FILTERS); setPage(1) }
  const filtered = !!search || Object.keys({ ...DEFAULT_FILTERS, ...colFilters }).some((k) => (colFilters[k] || '') !== (DEFAULT_FILTERS[k] ?? ''))
  const toggleSort = (key: string) => { setPrefs((p) => ({ ...p, sort: p.sort === key ? `-${key}` : key })); setPage(1) }
  const exportExcel = async () => {
    setExporting(true)
    try {
      toast.success('Excel descargado', await downloadFile('/sales/export.xlsx', filters))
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
      <PageHeader title="Ventas" actions={<div className="flex gap-2">
        {can([UI.ventaBoleta], 'add') && <Link to="/creditos/venta-boleta"><Button><Receipt size={16} /> Boleta</Button></Link>}
        {can([UI.ventaFactura], 'add') && <Link to="/creditos/venta-factura"><Button variant="secondary"><FileText size={16} /> Factura</Button></Link>}
      </div>} />

      <GridToolbar fetching={list.isFetching} onRefresh={() => list.refetch()} search={search} onSearch={(v) => { setSearch(v); setPage(1) }}
        placeholder="Cliente, DNI/RUC, Nº de comprobante o ID" active={activeCols.length} onFilters={() => setFiltersOpen(true)}
        columns={<ColumnsMenu columns={COLUMNS} prefs={prefs} setPrefs={setPrefs} defaults={DEFAULT_PREFS.cols} />}
        more={<MoreMenu items={[{ label: exporting ? 'Exportando…' : 'Exportar a Excel', icon: <FileSpreadsheet size={15} />, onClick: exportExcel, disabled: exporting || !total }]} />}>
        <div className="max-sm:hidden sm:w-48"><Select value={colFilters.due || (colFilters.voucher_type ?? '')} aria-label="Tipo"
          onChange={(e) => setFilter(['PENDIENTE', 'VENCIDA'].includes(e.target.value) ? { voucher_type: 'I', due: e.target.value } : { voucher_type: e.target.value, due: '' })}>
          <option value="">Todos (con contratos)</option>
          {TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          <option value="PENDIENTE">Facturas por cobrar</option>
          <option value="VENCIDA">Facturas con cuotas vencidas</option>
        </Select></div>
      </GridToolbar>

      <div className="flex flex-wrap items-center gap-x-3">
        {/* El tipo ya se ve en su selector, que en el celular no aparece */}
        <FilterChips columns={activeCols.filter((c) => c.key !== 'type' || isPhone())} specs={specs} values={colFilters} onClear={clearCol} />
        {filtered && <ClearFilters onClick={clearFilters} />}
      </div>

      <ErrorBox error={list.error} />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <GridScroll>
          <table className="rtable w-full text-[0.8125rem] outline-none" tabIndex={0} onKeyDown={onKey} aria-label="Ventas">
            <thead className="sticky top-0 z-[1] border-b border-slate-200 bg-slate-50 text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                {cols.map((c) => (
                  <th key={c.key} aria-label={c.label} aria-sort={sortState(prefs.sort, c.sort)}
                    className={`px-2.5 py-2 whitespace-nowrap ${c.width ?? ''} ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'}`}>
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
              {rows.map((s) => (
                <tr key={s.id}
                  onClick={() => (opensOnTap() ? open(s.id) : setSelected(s.id))}
                  onDoubleClick={() => open(s.id)} title="Doble clic para ver la venta"
                  aria-selected={selected === s.id}
                  className={`cursor-pointer border-t border-slate-100 select-none ${selected === s.id ? 'bg-brand-50 ring-1 ring-brand-500/40 ring-inset' : 'odd:bg-slate-50/40 hover:bg-slate-50'}`}>
                  {cols.map((col) => (
                    <td key={col.key}
                      className={`px-2.5 py-1.5 sm:whitespace-nowrap ${col.key === 'client' ? 'rt-title sm:max-w-0 sm:truncate' : col.key === 'id' || col.key === 'number' ? 'rt-hide' : ''} ${col.align === 'right' ? 'text-right tabular-nums' : col.align === 'center' ? 'text-center' : ''}`}
                      title={col.key === 'client' ? s.cus_name : undefined}>
                      {col.cell(s)}
                    </td>
                  ))}
                </tr>
              ))}
              {list.data && rows.length === 0 && <EmptyRow cols={cols.length}>No hay ventas con esos filtros.</EmptyRow>}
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
          <Button onClick={() => setFiltersOpen(false)}>Ver {total.toLocaleString('es-PE')} venta{total === 1 ? '' : 's'}</Button>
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
      {viewing !== null && <SaleDetail id={viewing} onClose={() => setParams({})} />}
    </>
  )
}

function SaleDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useQuery({ queryKey: ['sale', id], queryFn: () => api<ApiResponse<Sale>>(`/sales/${id}`).then((r) => r.data) })
  const s = q.data
  const note = htmlToText(s?.note)
  const igv = s ? Math.round((Number(s.total) - Number(s.subtotal) - Number(s.charge) + Number(s.discount)) * 100) / 100 : 0
  return (
    <Modal wide open title={s ? s.voucher : `Venta #${id}`} onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Cerrar</Button>}>
      <ErrorBox error={q.error} />
      {!s ? <p className="text-sm text-slate-500">Cargando…</p> : (
        <div className="space-y-4 text-sm">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2"><dt className="text-xs text-slate-500">Cliente</dt><dd className="font-medium">{s.cus_name}</dd>
              <dd className="text-xs text-slate-500">{s.cus_idn ?? ''}{s.cus_address ? ` · ${s.cus_address}` : ''}</dd></div>
            <div><dt className="text-xs text-slate-500">Fecha</dt><dd className="font-medium">{fmtDate(s.date)}</dd></div>
            <div><dt className="text-xs text-slate-500">Tienda</dt><dd className="font-medium">{s.store_name}</dd></div>
            <div><dt className="text-xs text-slate-500">Forma de pago</dt><dd className="font-medium">{s.paymentmethod}</dd></div>
            <div><dt className="text-xs text-slate-500">Registrado por</dt><dd>{s.add_by ?? '—'} · {s.add_time ? fmtDate(s.add_time) : ''}</dd></div>
            {s.credit_id && <div className="col-span-full"><dt className="text-xs text-slate-500">Crédito</dt>
              <dd><Link className="text-brand-700 underline" to={`/creditos?ver=${s.credit_id}`}>Ver crédito #{s.credit_id} (cronograma y pagos)</Link></dd></div>}
            {note && <div className="col-span-full"><dt className="text-xs text-slate-500">Nota</dt><dd className="whitespace-pre-line">{note}</dd></div>}
          </dl>
          <SaleQuotas sale={s} />
          <SaleEDocs sale={s} />
          <SaleLines lines={s.lines} />
          <div className="ml-auto w-64 space-y-1">
            {s.voucher_type !== 'C' && Number(s.subtotal) > 0 && <>
              <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{money(s.subtotal)}</span></div>
              {Number(s.charge) > 0 && <div className="flex justify-between"><span>Recargo</span><span className="tabular-nums">{money(s.charge)}</span></div>}
              {Number(s.discount) > 0 && <div className="flex justify-between"><span>Descuento</span><span className="tabular-nums">−{money(s.discount)}</span></div>}
              {igv > 0.004 && <div className="flex justify-between"><span>IGV</span><span className="tabular-nums">{money(igv)}</span></div>}
            </>}
            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold"><span>Total</span><span className="tabular-nums">{money(s.total)}</span></div>
            {s.voucher_type !== 'C' && <div className="flex justify-between text-slate-500"><span>Cobrado</span><span className="tabular-nums">{money(s.paid_amount)}</span></div>}
          </div>
        </div>
      )}
    </Modal>
  )
}
