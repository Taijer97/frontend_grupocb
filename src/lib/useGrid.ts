import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { useDebounced } from '../components/ui'
import { api } from './api'
import { isActive, specParams, type FilterSpec, type FilterValues } from './columnFilters'
import { isoDate } from './format'
import { defaultPrefs, loadPrefs } from './grid'
import type { ApiList } from './types'

/** Una columna de la tabla. `key` es también el nombre con el que el servidor ordena por ella. */
export interface GridCol<T> {
  key: string
  label: string
  cell: (row: T) => ReactNode
  sort?: false
  align?: 'right' | 'center'
  /** Oculta de entrada: se activa en «Columnas». */
  hidden?: true
  filter?: FilterSpec
  /** Encabeza la tarjeta en el celular. */
  title?: true
  phone?: 'hide'
  width?: string
  /** Botones de la fila: sin encabezado, siempre visible y sin abrir la ficha. */
  action?: true
}
/** Filtro con su propio selector en la barra; no necesita ser una columna. */
export interface QuickFilter { key: string; label: string; filter: Extract<FilterSpec, { kind: 'list' }>; hint?: string }

type Query = Record<string, string | number | boolean | null | undefined>

/** Fechas de uso frecuente: [desde, hasta]. */
export function periods(): { label: string; from: string; to: string }[] {
  const today = isoDate()
  const [y, m, d] = today.split('-').map(Number)
  const day = (year: number, month: number, n: number) => { // con mes y día fuera de rango, Date pasa al que corresponde
    const x = new Date(year, month - 1, n)
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  }
  return [
    { label: 'Hoy', from: today, to: today },
    { label: 'Últimos 7 días', from: day(y, m, d - 6), to: today },
    { label: 'Este mes', from: day(y, m, 1), to: day(y, m + 1, 0) },
    { label: 'Mes pasado', from: day(y, m - 1, 1), to: day(y, m, 0) },
    { label: 'Este año', from: `${y}-01-01`, to: `${y}-12-31` },
    { label: 'Año pasado', from: `${y - 1}-01-01`, to: `${y - 1}-12-31` },
  ]
}

/**
 * Estado de una tabla de listado: búsqueda, filtros, orden, página y columnas (estas últimas, guardadas en el navegador).
 * Se dibuja con components/Grid. `extra` son los parámetros que la página maneja por su cuenta; al cambiar, vuelve a la página 1.
 */
export function useGrid<T, L extends ApiList<T> = ApiList<T>>({ id, queryKey, path, columns, quick = [], period, sort = '', extra = {}, initial = {}, adjust = (p) => p }: {
  /** Nombre con el que se guardan las preferencias. */
  id: string
  queryKey: unknown[]
  path: string
  columns: GridCol<T>[]
  quick?: QuickFilter[]
  /** Columna de fecha que además tiene un selector de periodos en la barra. */
  period?: string
  sort?: string
  extra?: Query
  initial?: FilterValues
  /** Para cambiar otros filtros junto con el elegido. */
  adjust?: (patch: FilterValues) => FilterValues
}) {
  const refs = columns.filter((c) => !c.action).map((c) => ({ key: c.key, label: c.label, visible: !c.hidden, sort: c.sort === false ? undefined : c.key }))
  const [defaults] = useState(() => defaultPrefs(refs, sort))
  const store = `gnsis.${id}.table`
  const [prefs, setPrefs] = useState(() => loadPrefs(store, refs, defaults))
  useEffect(() => { localStorage.setItem(store, JSON.stringify(prefs)) }, [store, prefs])
  const [search, setText] = useState('')
  const [values, setValues] = useState<FilterValues>(initial)
  const [page, setPage] = useState(1)
  const q = useDebounced(search.trim())
  const debounced = useDebounced(values)

  const extraKey = JSON.stringify(extra)
  const [lastExtra, setLastExtra] = useState(extraKey)
  if (extraKey !== lastExtra) { setLastExtra(extraKey); setPage(1) }

  const query: Query = { q, ...debounced, ...extra, sort: prefs.sort }
  const list = useQuery({
    queryKey: [...queryKey, query, page, prefs.take],
    queryFn: () => api<L>(path, { query: { ...query, page, take: prefs.take } }),
    placeholderData: keepPreviousData,
  })
  const total = list.data?.total ?? 0
  // Si se borró lo último de la página final, se muestra la anterior
  const pages = Math.max(1, Math.ceil(total / prefs.take))
  if (list.data && !list.isPlaceholderData && page > pages) setPage(pages)

  const filters: { key: string; label: string; filter: FilterSpec }[] = [...quick, ...columns.flatMap((c) => (c.filter ? [{ key: c.key, label: c.label, filter: c.filter }] : []))]
  const active = filters.filter((f) => isActive(f.filter, values))
  const setFilter = (patch: FilterValues) => { setValues((v) => ({ ...v, ...adjust(patch) })); setPage(1) }
  return {
    columns, refs, quick, period, filters, active, values, setFilter, search, page, setPage, prefs, setPrefs, defaults, list, query, total,
    rows: list.data?.data ?? ([] as T[]),
    filtered: !!search || active.length > 0,
    setSearch: (v: string) => { setText(v); setPage(1) },
    setSort: (s: string) => { setPrefs((p) => ({ ...p, sort: s })); setPage(1) },
    setTake: (take: number) => { setPrefs((p) => ({ ...p, take })); setPage(1) },
    clear: (key: string) => setFilter(Object.fromEntries(filters.filter((f) => f.key === key).flatMap((f) => specParams(f.filter)).map((p) => [p, '']))),
    clearFilters: () => { setValues({}); setPage(1) },
    clearAll: () => { setText(''); setValues({}); setPage(1) },
  }
}
export type GridState<T, L extends ApiList<T> = ApiList<T>> = ReturnType<typeof useGrid<T, L>>
