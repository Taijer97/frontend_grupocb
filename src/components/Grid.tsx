import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { FilterEditor, HeaderFilter } from './ColumnFilter'
import { ClearFilters, ColumnsMenu, FilterChips, GridFooter, GridScroll, GridToolbar, MobileSort, SortIcon } from './DataGrid'
import { Button, EmptyRow, ErrorBox, Modal, Select, SkeletonRows } from './ui'
import { isPhone, sortState } from '../lib/grid'
import type { ApiList } from '../lib/types'
import { periods, type GridState } from '../lib/useGrid'

/**
 * Tabla de listado con la misma forma que Créditos, Ventas y Compras: buscador, selectores, un filtro y el orden en cada
 * encabezado, columnas a elección y paginación siempre a la vista. El estado viene de lib/useGrid.
 */
export default function Grid<T extends object, L extends ApiList<T> = ApiList<T>>({ g, label, noun, placeholder, rowKey, onOpen, openHint, rowClass, empty, emptyAction, more, tools, tour, searchTour }: {
  g: GridState<T, L>
  label: string
  noun: [string, string]
  placeholder: string
  rowKey?: (row: T) => string | number
  onOpen?: (row: T) => void
  openHint?: string
  rowClass?: (row: T) => string
  empty: ReactNode
  emptyAction?: ReactNode
  /** Menú «Más». */
  more?: ReactNode
  /** Otros controles de la barra. */
  tools?: ReactNode
  tour?: string
  searchTour?: string
}) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selected, setSelected] = useState<string | number | null>(null)
  const { list, rows, prefs, values, total } = g
  const keyOf = rowKey ?? ((r: T) => (r as { id: number }).id)
  const cols = g.columns.filter((c) => c.action || prefs.cols.includes(c.key))
  const specs = Object.fromEntries(g.filters.map((f) => [f.key, f.filter]))
  // Lo que ya se ve en su selector no se repite como etiqueta; en el celular esos selectores no aparecen
  const quickKeys = new Set(isPhone() ? [] : g.quick.map((f) => f.key))
  const sortBy = (key: string) => g.setSort(prefs.sort === key ? `-${key}` : key)

  const onKey = (e: KeyboardEvent<HTMLTableElement>) => {
    if (!onOpen || !rows.length || (e.target as HTMLElement).closest('button, a, input')) return
    const i = rows.findIndex((r) => keyOf(r) === selected)
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelected(keyOf(rows[Math.min(rows.length - 1, i + 1)])) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSelected(keyOf(rows[Math.max(0, i - 1)])) }
    else if (e.key === 'Enter' && rows[i]) { e.preventDefault(); onOpen(rows[i]) }
  }

  const dates = g.period ? specs[g.period] : undefined
  const ranges = periods()
  let periodSelect: ReactNode = null
  if (dates?.kind === 'dates') {
    const [from, to] = [values[dates.from] ?? '', values[dates.to] ?? '']
    const now = !from && !to ? '' : (ranges.find((r) => r.from === from && r.to === to)?.label ?? 'otro')
    periodSelect = (
      <div className="max-sm:hidden sm:w-40">
        <Select value={now} aria-label="Periodo" onChange={(e) => {
          const r = ranges.find((x) => x.label === e.target.value)
          g.setFilter({ [dates.from]: r?.from ?? '', [dates.to]: r?.to ?? '' })
        }}>
          <option value="">Todas las fechas</option>
          {ranges.map((r) => <option key={r.label}>{r.label}</option>)}
          {now === 'otro' && <option value="otro" disabled>Otras fechas</option>}
        </Select>
      </div>
    )
  }

  return (
    <>
      <div data-tour={searchTour}>
        <GridToolbar fetching={list.isFetching} onRefresh={() => list.refetch()} search={g.search} onSearch={g.setSearch} placeholder={placeholder}
          active={g.active.length} onFilters={() => setFiltersOpen(true)}
          columns={<ColumnsMenu columns={g.refs} prefs={prefs} setPrefs={g.setPrefs} defaults={g.defaults.cols} />} more={more}>
          {tools}
          {g.quick.map((f) => (
            <div key={f.key} className="max-sm:hidden sm:w-44">
              <Select value={values[f.filter.param] ?? ''} onChange={(e) => g.setFilter({ [f.filter.param]: e.target.value })} aria-label={f.label} title={f.hint ?? f.label}>
                <option value="">{f.filter.all ?? 'Todos'}</option>
                {f.filter.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </div>
          ))}
          {periodSelect}
        </GridToolbar>
      </div>

      <div className="flex flex-wrap items-center gap-x-3">
        <FilterChips columns={g.active.filter((f) => !quickKeys.has(f.key))} specs={specs} values={values} onClear={g.clear} />
        {g.filtered && <ClearFilters onClick={g.clearAll} />}
      </div>

      <ErrorBox error={list.error} />
      <div data-tour={tour} className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <GridScroll>
          <table className="rtable w-full text-[0.8125rem] outline-none" tabIndex={onOpen ? 0 : undefined} onKeyDown={onKey} aria-label={label}>
            <thead className="sticky top-0 z-[1] border-b border-slate-200 bg-slate-50 text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                {cols.map((c) => (c.action ? <th key={c.key} className="w-10" aria-label="" /> : (
                  <th key={c.key} aria-label={c.label} aria-sort={c.sort === false ? undefined : sortState(prefs.sort, c.key)}
                    className={`px-2.5 py-2 whitespace-nowrap ${c.width ?? ''} ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'}`}>
                    <span className={`inline-flex items-center gap-0.5 ${c.align === 'right' ? 'flex-row-reverse' : ''}`}>
                      {c.sort === false ? c.label : (
                        <button type="button" onClick={() => sortBy(c.key)}
                          className={`inline-flex items-center gap-0.5 uppercase hover:text-slate-800 ${prefs.sort.replace('-', '') === c.key ? 'text-slate-800' : ''}`}>
                          {c.label}
                          <SortIcon dir={sortState(prefs.sort, c.key)} />
                        </button>
                      )}
                      {c.filter && <HeaderFilter label={c.label} spec={c.filter} values={values} onChange={g.setFilter} />}
                    </span>
                  </th>
                )))}
              </tr>
            </thead>
            <tbody className={list.isFetching ? 'opacity-60' : ''}>
              {rows.map((r) => {
                const k = keyOf(r)
                return (
                  <tr key={k} onClick={onOpen && (() => { setSelected(k); onOpen(r) })} title={onOpen && openHint} aria-selected={onOpen ? selected === k : undefined}
                    className={`border-t border-slate-100 ${onOpen ? 'cursor-pointer' : ''} ${selected === k ? 'bg-brand-50 ring-1 ring-brand-500/40 ring-inset' : 'odd:bg-slate-50/40 hover:bg-slate-50'} ${rowClass?.(r) ?? ''}`}>
                    {cols.map((c) => (
                      <td key={c.key} onClick={c.action && ((e) => e.stopPropagation())}
                        className={`px-2.5 py-1.5 ${c.title ? 'rt-title' : c.phone === 'hide' ? 'rt-hide' : ''} ${c.action ? 'cursor-default' : ''} ${c.align === 'right' ? 'text-right tabular-nums' : c.align === 'center' ? 'text-center' : ''}`}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                )
              })}
              {list.data && rows.length === 0 && <EmptyRow cols={cols.length} action={g.filtered ? undefined : emptyAction}>{g.filtered ? `No hay ${noun[1]} con esos filtros.` : empty}</EmptyRow>}
              {list.isPending && <SkeletonRows cols={cols.length} />}
            </tbody>
          </table>
        </GridScroll>
        <GridFooter page={g.page} take={prefs.take} total={total} onPage={g.setPage} onTake={g.setTake} />
      </div>

      <Modal open={filtersOpen} title="Filtros y orden" onClose={() => setFiltersOpen(false)}
        footer={<>
          <Button variant="secondary" onClick={g.clearFilters}>Quitar todos</Button>
          <Button onClick={() => setFiltersOpen(false)}>Ver {total.toLocaleString('es-PE')} {total === 1 ? noun[0] : noun[1]}</Button>
        </>}>
        <div className="space-y-3">
          <MobileSort columns={g.refs} sort={prefs.sort} onSort={g.setSort} />
          {g.filters.map((f) => (
            <div key={f.key}>
              <div className="mb-1 text-xs font-medium text-slate-700">{f.label}</div>
              <FilterEditor spec={f.filter} values={values} onChange={g.setFilter} />
            </div>
          ))}
        </div>
      </Modal>
    </>
  )
}

/** Texto que se corta en la computadora y se lee completo al pasar el mouse o en el celular. */
export const Cut = ({ text, max = 'sm:max-w-56', className = '' }: { text: string | null | undefined; max?: string; className?: string }) => (
  <span className={`block sm:truncate ${max} ${className}`} title={text || undefined}>{text || '—'}</span>
)
