import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { useAuth } from './auth'
import { actionFor, itemFor, screensFor, type MenuGroup } from './menu'
import { UI, useCan, useCanOpen } from './permissions'

export interface MenuConfig { hidden: string[]; labels: Record<string, string>; order: string[]; dev?: Record<string, string> }
export const EMPTY_MENU_CONFIG: MenuConfig = { hidden: [], labels: {}, order: [] }

/** Cambios al menú hechos en Administración › Menú de inicio (para todos los usuarios). */
export function useMenuConfig() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['menu-config'], enabled: !!user, staleTime: 5 * 60_000,
    queryFn: () => api<MenuConfig>('/menu-config'),
  }).data ?? EMPTY_MENU_CONFIG
}

/** Apartados que nunca se ocultan: desde ellos se deshacen los cambios. */
export const alwaysVisible = (path: string) => path === '/admin/menu' || path.startsWith('/desarrollador')

/** Aplica ocultos y nombres. */
export function applyMenuConfig(groups: MenuGroup[], cfg: MenuConfig): MenuGroup[] {
  const hidden = new Set(cfg.hidden.filter((p) => !alwaysVisible(p)))
  return groups.map((g) => ({
    ...g,
    items: g.items.filter((i) => !hidden.has(i.path)).map((i) => (cfg.labels[i.path] ? { ...i, label: cfg.labels[i.path] } : i)),
  }))
}

/**
 * Apartados en desarrollo (Desarrollador › Estado de apartados).
 * `noteFor` da el aviso si la ruta es de un apartado en desarrollo; `blocked` dice si a este usuario no se le abre.
 */
export function useModules() {
  const dev = useMenuConfig().dev ?? {}
  const developer = useCan()([UI.estadoApartados])
  const noteFor = (path: string): string | undefined => {
    const item = itemFor(path)
    return item && Object.hasOwn(dev, item.path) ? dev[item.path] : undefined
  }
  return { noteFor, blocked: (path: string) => !developer && noteFor(path) !== undefined }
}

/** ¿Se le puede ofrecer esta ruta al usuario? Tiene permiso y el apartado no está en desarrollo para él. */
export function useCanGo() {
  const can = useCanOpen()
  const { blocked } = useModules()
  return (path: string) => !blocked(path) && can(screensFor(path), actionFor(path))
}
