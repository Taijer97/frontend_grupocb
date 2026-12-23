import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Eye, FileSpreadsheet, Filter, FilterX, Plus, RefreshCw, Search } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FilterEditor, HeaderFilter } from '../components/ColumnFilter'
import { ColumnsMenu, FilterChips, GridFooter, MobileSort, MoreMenu, SortIcon } from '../components/DataGrid'
import { Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Select, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import PendingDeletion from '../components/PendingDeletion'
import RegisterProgress from '../components/RegisterProgress'
import { useCurrencies, useLocations } from '../lib/catalog'
import { isActive, specParams, type FilterSpec, type FilterValues } from '../lib/columnFilters'
import { downloadFile } from '../lib/download'
import { fmtDate, money, voucherLabel } from '../lib/format'
import { defaultPrefs, isPhone, loadPrefs, sortState } from '../lib/grid'
import { useStamped } from '../lib/registerProgress'
import { toast } from '../lib/toast'
import type { ApiList, ApiResponse, Buy, BuySummary } from '../lib/types'
import { UI, useCan } from '../lib/permissions'

/*
 * Compras, con la misma tabla que Créditos y Ventas: columnas para mostrar u ocultar, orden al tocar el
 * encabezado, un filtro en cada columna, 25–250 registros por página y Exportar a Excel.
 */

function StatusBadge({ b }: { b: BuySummary }) {
  if (b.type === 'REVERSAL') return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-amber-700">Anulación de #{b.reverses_id}</span>
  if (b.status === 'REVERSED') return <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Anulada</span>
  return <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">Registrada</span>
}

type Col = { key: string; label: string; sort?: string; align?: 'right' | 'center'; visible: boolean; width?: string; cell: (b: BuySummary) => ReactNode }

const TAX_MODES = [
  { value: 'TAXED', label: 'Precio incluye IGV' },
  { value: 'UNTAXED', label: 'Precio sin IGV' },
  { value: 'FREE', label: 'Exonerado' },
]
const amount = (v: string | null, sign: string) => (v === null ? '—' : <span className={Number(v) < 0 ? 'text-red-600' : ''}>{money(v, sign)}</span>)

const COLUMNS: Col[] = [
  { key: 'id', label: 'ID', sort: 'id', align: 'right', visible: true, width: 'w-16', cell: (b) => <span className="text-slate-500 tabular-nums">{b.id}</span> },
  { key: 'date', label: 'Fecha', sort: 'date', visible: true, width: 'w-24', cell: (b) => <span className="tabular-nums">{fmtDate(b.date)}</span> },
  { key: 'type', label: 'Tipo', sort: 'voucher_type', visible: true, cell: (b) => (b.voucher_type === 'I' ? 'Factura' : 'Boleta') },
  { key: 'number', label: 'Comprobante', sort: 'number', visible: true, cell: (b) => <span className="font-mono text-xs">{b.number}</span> },
  { key: 'ruc', label: 'RUC', sort: 'supplier_idn', visible: false, cell: (b) => <span className="tabular-nums">{b.supplier_idn || '—'}</span> },
  {
    key: 'supplier', label: 'Proveedor', sort: 'supplier_name', visible: true,
    cell: (b) => <><span className="font-medium text-slate-800">{b.supplier_name}</span><span className="ml-1.5 text-xs font-normal text-slate-400 sm:hidden">#{b.id}</span></>,
  },
  { key: 'location', label: 'Ubicación', sort: 'location_name', visible: true, cell: (b) => b.location_name },
  { key: 'currency', label: 'Moneda', sort: 'currency', align: 'center', visible: false, cell: (b) => b.currency_sign },
  { key: 'rate', label: 'T. cambio', sort: 'conversionrate', align: 'right', visible: false, cell: (b) => b.conversionrate },
  { key: 'tax_mode', label: 'IGV', sort: 'tax_mode', visible: false, cell: (b) => TAX_MODES.find((t) => t.value === b.tax_mode)?.label ?? '—' },
  { key: 'subtotal', label: 'Subtotal', sort: 'subtotal', align: 'right', visible: false, cell: (b) => amount(b.subtotal, b.currency_sign) },
  { key: 'tax', label: 'Impuesto', sort: 'tax', align: 'right', visible: false, cell: (b) => amount(b.tax, b.currency_sign) },
  { key: 'total', label: 'Total', sort: 'total', align: 'right', visible: true, cell: (b) => <span className="font-medium">{amount(b.total, b.currency_sign)}</span> },
  { key: 'state', label: 'Estado', sort: 'state', visible: true, cell: (b) => <StatusBadge b={b} /> },
  { key: 'note', label: 'Nota', sort: 'note', visible: false, cell: (b) => <span className="block max-w-64 truncate" title={b.note ?? undefined}>{b.note || '—'}</span> },
  { key: 'add_time', label: 'Registro', sort: 'add_time', visible: false, cell: (b) => `${fmtDate(b.add_time)} ${b.add_time.slice(11, 16)}` },
  { key: 'add_by', label: 'Registrado por', sort: 'add_by', visible: false, cell: (b) => b.add_by ?? '—' },
]

const STATES = [
  { value: 'POSTED', label: 'Registradas' },
  { value: 'REVERSED', label: 'Anuladas' },
  { value: 'REVERSAL', label: 'Anulaciones' },
]

/** Filtro de cada columna (parámetros de GET /buys). */
function filterSpecs(cat: { locations?: { id: number; name: string }[]; currencies?: { id: number; name: string; sign: string }[] }): Record<string, FilterSpec> {
  const range = (p: string): FilterSpec => ({ kind: 'range', min: `${p}_min`, max: `${p}_max` })
  return {
    id: { kind: 'text', param: 'id', placeholder: 'ID exacto', numeric: true },
    date: { kind: 'dates', from: 'date_from', to: 'date_to' },
    type: { kind: 'list', param: 'voucher_type', options: [{ value: 'I', label: 'Factura' }, { value: 'T', label: 'Boleta' }] },
    number: { kind: 'text', param: 'number', placeholder: 'Ej.: 001-000100 o 100' },
    ruc: { kind: 'text', param: 'supplier_idn', numeric: true },
    supplier: { kind: 'text', param: 'supplier_name', placeholder: 'Nombre o razón social…' },
    location: { kind: 'list', param: 'location_id', options: (cat.locations ?? []).map((l) => ({ value: String(l.id), label: l.name })) },
    currency: { kind: 'list', param: 'currency_id', options: (cat.currencies ?? []).map((c) => ({ value: String(c.id), label: `${c.sign} ${c.name}` })) },
    rate: range('conversionrate'),
    tax_mode: { kind: 'list', param: 'tax_mode', options: TAX_MODES },
    subtotal: range('subtotal'),
    tax: range('tax'),
    total: range('total'),
    state: { kind: 'list', param: 'state', options: STATES },
    note: { kind: 'text', param: 'note' },
    add_time: { kind: 'dates', from: 'add_from', to: 'add_to' },
    add_by: { kind: 'text', param: 'add_by' },
  }
}

const PREFS_KEY = 'gnsis.buys.table'
const DEFAULT_PREFS = defaultPrefs(COLUMNS, '-date')

export default function Buys() {
  const can = useCan()
  const locations = useLocations()
  const currencies = useCurrencies()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [colFilters, setColFilters] = useState<FilterValues>({})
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
    queryKey: ['buys', filters, page, prefs.take],
    queryFn: () => api<ApiList<BuySummary>>('/buys', { query: { ...filters, page, take: prefs.take } }),
    placeholderData: keepPreviousData,
  })
  const rows = list.data?.data ?? []
  const total = list.data?.total ?? 0
  const cols = COLUMNS.filter((c) => prefs.cols.includes(c.key))
  const specs = filterSpecs({ locations: locations.data, currencies: currencies.data })
  const activeCols = COLUMNS.filter((c) => specs[c.key] && isActive(specs[c.key], colFilters))
  const setFilter = (patch: FilterValues) => { setColFilters((f) => ({ ...f, ...patch })); setPage(1) }
  const clearCol = (key: string) => setFilter(Object.fromEntries(specParams(specs[key]).map((p) => [p, ''])))
  const clearFilters = () => { setSearch(''); setColFilters({}); setPage(1) }
  const toggleSort = (key: string) => { setPrefs((p) => ({ ...p, sort: p.sort === key ? `-${key}` : key })); setPage(1) }
  const exportExcel = async () => {
    setExporting(true)
    try {
      toast.success('Excel descargado', await downloadFile('/buys/export.xlsx', filters))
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
      <PageHeader title="Compras" actions={can([UI.compras], 'add') && <Link to="/compras/nueva"><Button><Plus size={16} /> Nueva compra</Button></Link>} />

      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex gap-2 lg:col-span-2">
          <Button variant="secondary" className="shrink-0 px-2.5" onClick={() => list.refetch()} aria-label="Actualizar" title="Actualizar">
            <RefreshCw size={16} className={list.isFetching ? 'animate-spin' : ''} />
          </Button>
          <div className="relative min-w-0 flex-1">
            <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
            <Input className="pl-9" placeholder="Proveedor, RUC, N° de comprobante o ID" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
          </div>
        </div>
        <Select className="max-sm:hidden" value={colFilters.state ?? ''} onChange={(e) => setFilter({ state: e.target.value })} aria-label="Estado">
          <option value="">Todos los estados</option>
          {STATES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </Select>
        <Button variant="secondary" className="sm:hidden" onClick={() => setFiltersOpen(true)}>
          <Filter size={15} /> Filtros
          {activeCols.length > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{activeCols.length}</span>}
        </Button>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Button variant="secondary" className="max-sm:hidden" disabled={!selected} onClick={() => selected && open(selected)}><Eye size={15} /> Ver</Button>
        {activeCols.length + (search ? 1 : 0) > 0 && (
          <Button variant="ghost" onClick={clearFilters}><FilterX size={15} /> Limpiar filtros</Button>
        )}
        <span className="hidden text-xs text-slate-400 lg:inline">{selected ? 'Doble clic o Enter para ver la compra' : 'Elige una compra para verla'}</span>
        <div className="ml-auto flex gap-2">
          <ColumnsMenu columns={COLUMNS} prefs={prefs} setPrefs={setPrefs} defaults={DEFAULT_PREFS.cols} />
          <MoreMenu items={[{ label: exporting ? 'Exportando…' : 'Exportar a Excel', icon: <FileSpreadsheet size={15} />, onClick: exportExcel, disabled: exporting || !total }]} />
        </div>
      </div>

      <FilterChips columns={activeCols} specs={specs} values={colFilters} onClear={clearCol} />

      <ErrorBox error={list.error} />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <div className="overflow-x-auto sm:max-h-[calc(100dvh-19rem)] sm:overflow-y-auto">
          <table className="rtable w-full text-[13px] outline-none" tabIndex={0} onKeyDown={onKey} aria-label="Compras">
            <thead className="sticky top-0 z-[1] border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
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
              {rows.map((b) => (
                <tr key={b.id}
                  onClick={() => (isPhone() ? open(b.id) : setSelected(b.id))}
                  onDoubleClick={() => open(b.id)}
                  aria-selected={selected === b.id}
                  className={`cursor-pointer border-t border-slate-100 select-none ${selected === b.id ? 'bg-brand-50 ring-1 ring-brand-500/40 ring-inset' : 'odd:bg-slate-50/40 hover:bg-slate-50'}`}>
                  {cols.map((col) => (
                    <td key={col.key}
                      className={`px-2.5 py-1.5 sm:whitespace-nowrap ${col.key === 'supplier' ? 'rt-title sm:max-w-80 sm:truncate' : col.key === 'id' ? 'rt-hide' : ''} ${col.align === 'right' ? 'text-right tabular-nums' : col.align === 'center' ? 'text-center' : ''}`}
                      title={col.key === 'supplier' ? b.supplier_name : undefined}>
                      {col.cell(b)}
                    </td>
                  ))}
                </tr>
              ))}
              {list.data && rows.length === 0 && <EmptyRow cols={cols.length}>No hay compras con esos filtros.</EmptyRow>}
              {list.isPending && <SkeletonRows cols={cols.length} />}
            </tbody>
          </table>
        </div>
        <GridFooter page={page} take={prefs.take} total={total} onPage={setPage}
          onTake={(n) => { setPrefs((p) => ({ ...p, take: n })); setPage(1) }} />
      </div>

      <Modal open={filtersOpen} title="Filtros y orden" onClose={() => setFiltersOpen(false)}
        footer={<>
          <Button variant="secondary" onClick={() => { setColFilters({}); setPage(1) }}>Quitar todos</Button>
          <Button onClick={() => setFiltersOpen(false)}>Ver {total.toLocaleString('es-PE')} compra{total === 1 ? '' : 's'}</Button>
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
      {viewing !== null && <BuyDetail id={viewing} onClose={() => setParams({})} onOpen={open} />}
    </>
  )
}

function BuyDetail({ id, onClose, onOpen }: { id: number; onClose: () => void; onOpen: (id: number) => void }) {
  const qc = useQueryClient()
  const can = useCan()
  const [reversing, setReversing] = useState(false)
  const [reason, setReason] = useState('')
  const buy = useQuery({ queryKey: ['buy', id], queryFn: () => api<ApiResponse<Buy>>(`/buys/${id}`).then((r) => r.data) })
  const reverse = useStamped(() => api(`/buys/${id}/reverse`, { method: 'POST', body: { reason: reason.trim() } }), () => {
    setReversing(false)
    setReason('')
    qc.invalidateQueries({ queryKey: ['buy', id] })
    qc.invalidateQueries({ queryKey: ['admin'] })
  })
  const b = buy.data
  const canReverse = can([UI.compras], 'delete') && b?.type === 'STANDARD' && b.status === 'POSTED' && !b.pending_deletion

  return (
    <Modal wide open title={b ? `Compra #${b.id}` : 'Compra'} onClose={onClose}
      footer={
        <>
          {canReverse && <Button variant="danger" onClick={() => setReversing(true)}><Ban size={15} /> Solicitar anulación</Button>}
          <Button variant="secondary" onClick={onClose}>Cerrar</Button>
        </>
      }>
      <ErrorBox error={buy.error} />
      {!b ? <p className="text-sm text-slate-500">Cargando…</p> : (
        <div className="space-y-4 text-sm">
          {b.pending_deletion && <PendingDeletion p={b.pending_deletion} what="Anulación de la compra" />}
          <div className="flex flex-wrap items-center gap-2"><StatusBadge b={b} />
            {b.reverses_id && <button className="text-xs text-brand-700 underline" onClick={() => onOpen(b.reverses_id!)}>Ver compra original</button>}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            <Item k="Comprobante" v={voucherLabel(b.voucher_type, b.voucher_series, b.voucher_num)} />
            <Item k="Fecha" v={fmtDate(b.date)} />
            <Item k="Proveedor" v={b.supplier_name} />
            <Item k="Ubicación" v={b.location_name} />
            <Item k="IGV" v={b.tax_free ? 'Exonerado' : b.buypricetaxed ? 'Precio incluye IGV' : 'Precio sin IGV'} />
            {b.currency_sign !== 'S/.' && <Item k="Tipo de cambio" v={b.conversionrate} />}
            <Item k="Registrado por" v={`${b.add_by ?? '—'} · ${fmtDate(b.add_time)}`} />
            {b.note && <Item k="Nota" v={b.note} />}
            {b.reversal_reason && <Item k="Motivo de anulación" v={b.reversal_reason} />}
          </dl>
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="rtable w-full">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr><th className="px-2 py-1.5">Producto</th><th className="px-2 py-1.5 text-right">Cant.</th>
                  <th className="px-2 py-1.5 text-right">Precio</th><th className="px-2 py-1.5 text-right">Total</th></tr>
              </thead>
              <tbody>
                {b.lines.map((l) => (
                  <tr key={l.id} className="border-t border-slate-100 align-top">
                    <td className="px-2 py-1.5">
                      <div><span className="font-mono text-xs text-slate-500">{l.product_code}</span> {l.description}</div>
                      {l.units.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {l.units.map((u) => (
                            <span key={u.id} className={`rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] ${u.deleted ? 'line-through opacity-60' : ''}`}
                              title={u.sold ? 'Vendida' : undefined}>
                              {Object.values(u.identifiers).join(' / ')}{u.sold && ' ✓'}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{l.quantity}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{money(l.buyprice, b.currency_sign)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{money(l.total, b.currency_sign)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ml-auto w-60 space-y-1 max-sm:w-full">
            <Row k="Subtotal" v={money(b.subtotal, b.currency_sign)} />
            <Row k="IGV" v={money(b.tax, b.currency_sign)} />
            <Row k="Total" v={money(b.total, b.currency_sign)} bold />
          </div>
        </div>
      )}
      {/* La ficha queda debajo: si se quitara, al volver por un error taparía la ventana del motivo */}
      {b && reverse.showing && (
        <RegisterProgress done={reverse.done} what="solicitud" code={`Compra #${b.id}`} customer={b.supplier_name}
          details={['Anular compra', money(b.total, b.currency_sign)]}
          saving="Avisando a los administradores" opening="Un administrador debe aprobarla; mientras tanto sigue igual" />
      )}
      <Modal open={reversing && !reverse.showing} title="Solicitar anulación de la compra" onClose={() => setReversing(false)}
        footer={<><Button variant="secondary" onClick={() => setReversing(false)}>Cancelar</Button>
          <Button variant="danger" disabled={reason.trim().length < 3} onClick={reverse.run}>Enviar solicitud</Button></>}>
        <ErrorBox error={reverse.error} />
        <p className="mb-3 text-sm text-slate-600">
          La solicitud queda pendiente hasta que un administrador la apruebe o rechace en Registros eliminados.
          Si se aprueba, se registrará una compra de anulación, se descontará el stock ingresado y las series registradas
          quedarán liberadas; eso no se puede deshacer.
        </p>
        <Field label="Motivo *"><Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Modal>
    </Modal>
  )
}

const Item = ({ k, v }: { k: string; v: string }) => (
  <div><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>
)
const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <div className={`flex justify-between ${bold ? 'border-t border-slate-200 pt-1 font-semibold' : ''}`}><span>{k}</span><span className="tabular-nums">{v}</span></div>
)
