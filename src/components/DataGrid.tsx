import {
  ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronUp, Columns3, Filter, FilterX, MoreHorizontal, RefreshCw, Search, X,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { describe, type FilterSpec, type FilterValues } from '../lib/columnFilters'
import { PAGE_SIZES, sortState, type ColRef, type GridPrefs } from '../lib/grid'
import { Button, Input, Select } from './ui'

/*
 * Piezas de las tablas al estilo del sistema anterior (Créditos, Ventas): menú de columnas, menú «Más»,
 * encabezado ordenable, etiquetas de filtros activos y pie con registros por página y «Mostrando».
 */

export function SortIcon({ dir }: { dir?: 'ascending' | 'descending' }) {
  if (dir === 'ascending') return <ChevronUp size={13} />
  if (dir === 'descending') return <ChevronDown size={13} />
  return <ChevronDown size={13} className="opacity-0" />
}

function PageInput({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  const [v, setV] = useState(String(page))
  const go = () => {
    const n = Math.min(pages, Math.max(1, Math.floor(Number(v)) || 1))
    setV(String(n))
    if (n !== page) onPage(n)
  }
  return (
    <Input className="!w-14 text-center tabular-nums" inputMode="numeric" value={v} aria-label="Página"
      onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} onBlur={go} onKeyDown={(e) => e.key === 'Enter' && go()} />
  )
}

/** Pie como el del sistema anterior: registros por página, páginas y «Mostrando». */
const offsetIn = (el: HTMLElement | null): number => (el ? el.offsetTop + offsetIn(el.offsetParent as HTMLElement | null) : 0)

/**
 * Zona con desplazamiento de una tabla: ocupa justo el alto que queda libre, para que su pie (el elemento que la sigue) se vea
 * siempre. En el celular las filas son tarjetas y se desplaza la página.
 */
export function GridScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = ref.current
    const main = box?.closest('main')
    if (!box || !main) return
    const fit = () => {
      if (!box.offsetParent) return // la pestaña está oculta
      const foot = (box.nextElementSibling as HTMLElement | null)?.offsetHeight ?? 0
      const free = main.clientHeight - (offsetIn(box) - offsetIn(main)) - foot - parseFloat(getComputedStyle(main).paddingBottom) - 2
      box.style.setProperty('--fit', `${Math.max(160, Math.floor(free))}px`)
    }
    fit()
    // Cambia con la ventana y con lo que aparezca encima de la tabla (filtros, avisos)
    const watch = new ResizeObserver(fit)
    watch.observe(main)
    const page = box.parentElement?.parentElement
    if (page) watch.observe(page)
    return () => watch.disconnect()
  }, [])
  return <div ref={ref} className="overflow-x-auto sm:max-h-[var(--fit)] sm:overflow-y-auto">{children}</div>
}

export function GridFooter({ page, take, total, onPage, onTake }: {
  page: number; take: number; total: number; onPage: (p: number) => void; onTake: (n: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / take))
  const from = total ? (page - 1) * take + 1 : 0
  const to = Math.min(total, page * take)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-slate-200 px-3 py-2 text-sm text-slate-500">
      <label className="flex items-center gap-2">
        <Select className="!w-20" value={take} onChange={(e) => onTake(Number(e.target.value))} aria-label="Registros por página">
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
        <span className="hidden whitespace-nowrap sm:inline">Registros por página</span>
      </label>
      <div className="flex items-center gap-1">
        <Button variant="ghost" className="px-2 max-sm:hidden" disabled={page <= 1} onClick={() => onPage(1)} aria-label="Primera página"><ChevronsLeft size={16} /></Button>
        <Button variant="ghost" className="px-2" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Anterior"><ChevronLeft size={16} /></Button>
        <span className="flex items-center gap-1.5 px-1 whitespace-nowrap">
          <span className="max-sm:hidden">Página</span>
          <PageInput key={page} page={page} pages={pages} onPage={onPage} />
          de {pages.toLocaleString('es-PE')}
        </span>
        <Button variant="ghost" className="px-2" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Siguiente"><ChevronRight size={16} /></Button>
        <Button variant="ghost" className="px-2 max-sm:hidden" disabled={page >= pages} onClick={() => onPage(pages)} aria-label="Última página"><ChevronsRight size={16} /></Button>
      </div>
      <span className="tabular-nums">Mostrando {from.toLocaleString('es-PE')} - {to.toLocaleString('es-PE')} de {total.toLocaleString('es-PE')}</span>
    </div>
  )
}

/** Orden de la tabla en el celular: allí las filas son tarjetas y no hay encabezado que tocar. */
export function MobileSort({ columns, sort, onSort }: {
  columns: { key: string; label: string; sort?: string }[]; sort: string; onSort: (sort: string) => void
}) {
  const key = sort.replace(/^-/, '')
  const desc = sortState(sort, key) === 'descending'
  return (
    <div className="border-b border-slate-200 pb-3 sm:hidden">
      <div className="mb-1 text-xs font-medium text-slate-700">Ordenar por</div>
      <div className="flex gap-2">
        <Select value={key} aria-label="Ordenar por" onChange={(e) => onSort(desc ? `-${e.target.value}` : e.target.value)}>
          {!key && <option value="">Lo más reciente</option>}
          {columns.filter((c) => c.sort).map((c) => <option key={c.key} value={c.sort}>{c.label}</option>)}
        </Select>
        <Button type="button" variant="secondary" disabled={!key} onClick={() => onSort(desc ? key : `-${key}`)}
          aria-label={desc ? 'Orden descendente: cambiar a ascendente' : 'Orden ascendente: cambiar a descendente'}>
          {desc ? <><ChevronDown size={15} /> Desc.</> : <><ChevronUp size={15} /> Asc.</>}
        </Button>
      </div>
    </div>
  )
}

/** Etiquetas de los filtros de columna activos, cada una con su ×. */
export function FilterChips({ columns, specs, values, onClear }: {
  columns: { key: string; label: string }[]; specs: Record<string, FilterSpec>; values: FilterValues; onClear: (key: string) => void
}) {
  if (!columns.length) return null
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {columns.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pr-1 pl-2.5 text-xs text-brand-700 ring-1 ring-brand-600/20 ring-inset">
          <b className="font-semibold">{c.label}:</b> {describe(specs[c.key], values)}
          <button type="button" onClick={() => onClear(c.key)} aria-label={`Quitar filtro de ${c.label}`}
            className="rounded-full p-0.5 hover:bg-brand-600/15 max-sm:p-2"><X size={12} /></button>
        </span>
      ))}
    </div>
  )
}

/** Menú desplegable simple que se cierra al hacer clic fuera o con Escape. */
function Dropdown({ button, children }: { button: (toggle: () => void, open: boolean) => ReactNode; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onEsc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onEsc)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onEsc) }
  }, [open])
  return (
    <div ref={ref} className="relative">
      {button(() => setOpen((o) => !o), open)}
      {open && (
        <div role="menu" className="pop-in absolute right-0 z-20 mt-1 min-w-52 rounded-lg border border-slate-200 bg-surface p-1 shadow-xl">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

export function ColumnsMenu({ columns, prefs, setPrefs, defaults }: {
  columns: ColRef[]; prefs: GridPrefs; setPrefs: (fn: (p: GridPrefs) => GridPrefs) => void; defaults: string[]
}) {
  const toggle = (key: string) => setPrefs((p) => {
    const on = p.cols.includes(key)
    if (on && p.cols.length === 1) return p
    // se respeta el orden de las columnas del sistema anterior
    const cols = on ? p.cols.filter((k) => k !== key) : columns.map((c) => c.key).filter((k) => k === key || p.cols.includes(k))
    return { ...p, cols }
  })
  return (
    <Dropdown button={(toggleOpen, open) => (
      <Button variant="secondary" onClick={toggleOpen} aria-expanded={open}><Columns3 size={15} /> <span className="max-sm:hidden">Columnas</span></Button>
    )}>
      {() => (
        <div className="max-h-80 overflow-y-auto">
          {columns.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-slate-50">
              <input type="checkbox" className="accent-brand-600" checked={prefs.cols.includes(c.key)} onChange={() => toggle(c.key)} />
              {c.label}
            </label>
          ))}
          <button type="button" className="mt-1 w-full border-t border-slate-100 px-2.5 pt-2 pb-1 text-left text-xs text-brand-700 hover:underline"
            onClick={() => setPrefs((p) => ({ ...p, cols: defaults }))}>
            Restablecer columnas
          </button>
        </div>
      )}
    </Dropdown>
  )
}

export function MoreMenu({ items }: { items: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean }[] }) {
  return (
    <Dropdown button={(toggle, open) => (
      <Button variant="secondary" onClick={toggle} aria-expanded={open}><MoreHorizontal size={15} /> Más</Button>
    )}>
      {(close) => items.map((it) => (
        <button key={it.label} type="button" role="menuitem" disabled={it.disabled}
          onClick={() => { close(); it.onClick() }}
          className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          {it.icon} {it.label}
        </button>
      ))}
    </Dropdown>
  )
}

/** Barra de las tablas en una sola fila: actualizar, buscar, el filtro principal (``children``), columnas y más. */
export function GridToolbar({ fetching, onRefresh, search, onSearch, placeholder, children, active, onFilters, columns, more }: {
  fetching: boolean; onRefresh: () => void; search: string; onSearch: (v: string) => void; placeholder: string; children: ReactNode
  active: number; onFilters: () => void; columns: ReactNode; more: ReactNode
}) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <div className="flex min-w-0 flex-1 basis-72 gap-2">
        <Button variant="secondary" className="shrink-0 px-2.5" onClick={onRefresh} aria-label="Actualizar" title="Actualizar">
          <RefreshCw size={16} className={fetching ? 'animate-spin' : ''} />
        </Button>
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder={placeholder} value={search} onChange={(e) => onSearch(e.target.value)} />
        </div>
      </div>
      <div className="max-sm:hidden sm:w-48">{children}</div>
      <div className="flex gap-2 max-sm:w-full">
        <Button variant="secondary" className="max-sm:flex-1 sm:hidden" onClick={onFilters}>
          <Filter size={15} /> Filtros
          {active > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{active}</span>}
        </Button>
        {columns}{more}
      </div>
    </div>
  )
}

export const ClearFilters = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="mb-2 inline-flex items-center gap-1 py-1 text-xs text-slate-500 hover:text-slate-800 max-sm:py-2"><FilterX size={13} /> Limpiar filtros</button>
)
