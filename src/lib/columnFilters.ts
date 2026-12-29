import { fmtDate } from './format'

/** Filtros por columna: cada uno se guarda como parámetros de la API (ver components/ColumnFilter). */
export type FilterSpec =
  | { kind: 'text'; param: string; placeholder?: string; numeric?: boolean }
  | { kind: 'list'; param: string; options: { value: string; label: string }[]; all?: string }
  | { kind: 'range'; min: string; max: string; integer?: boolean }
  | { kind: 'dates'; from: string; to: string }

export type FilterValues = Record<string, string>

export const specParams = (s: FilterSpec): string[] =>
  s.kind === 'range' ? [s.min, s.max] : s.kind === 'dates' ? [s.from, s.to] : [s.param]

export const isActive = (s: FilterSpec, v: FilterValues) => specParams(s).some((p) => (v[p] ?? '').trim() !== '')

/** Texto corto del filtro para la etiqueta de filtros activos. */
export function describe(s: FilterSpec, v: FilterValues): string {
  const get = (p: string) => (v[p] ?? '').trim()
  if (s.kind === 'text') return `«${get(s.param)}»`
  if (s.kind === 'list') return s.options.find((o) => o.value === get(s.param))?.label ?? get(s.param)
  const [a, b] = s.kind === 'range' ? [get(s.min), get(s.max)] : [get(s.from), get(s.to)]
  const f = (x: string) => (s.kind === 'dates' ? fmtDate(x) : x)
  if (a && b) return a === b ? f(a) : `${f(a)} – ${f(b)}`
  return a ? `desde ${f(a)}` : `hasta ${f(b)}`
}
