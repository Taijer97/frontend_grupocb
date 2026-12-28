/** Preferencias y orden de las tablas al estilo del sistema anterior (ver components/DataGrid). */

export const PAGE_SIZES = [25, 50, 100, 250]
export type GridPrefs = { cols: string[]; sort: string; take: number }
export type ColRef = { key: string; label: string; visible: boolean }

export const defaultPrefs = (columns: ColRef[], sort: string): GridPrefs =>
  ({ cols: columns.filter((c) => c.visible).map((c) => c.key), sort, take: 25 })

/** Columnas, orden y tamaño de página guardados en el navegador. */
export function loadPrefs(key: string, columns: ColRef[], defaults: GridPrefs): GridPrefs {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<GridPrefs> | null
    if (!p) return defaults
    return {
      cols: Array.isArray(p.cols) && p.cols.length ? p.cols.filter((k) => columns.some((c) => c.key === k)) : defaults.cols,
      sort: typeof p.sort === 'string' ? p.sort : defaults.sort,
      take: PAGE_SIZES.includes(Number(p.take)) ? Number(p.take) : defaults.take,
    }
  } catch {
    return defaults
  }
}

export const isPhone = () => window.matchMedia('(max-width: 639.98px)').matches
/** En celulares y tabletas la fila se abre con un toque; con mouse, con doble clic. */
export const opensOnTap = () => isPhone() || window.matchMedia('(pointer: coarse)').matches

export function sortState(sort: string, key?: string): 'ascending' | 'descending' | undefined {
  if (!key) return undefined
  if (sort === key) return 'ascending'
  if (sort === `-${key}`) return 'descending'
  return undefined
}
