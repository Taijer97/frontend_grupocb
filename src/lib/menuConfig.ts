import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { useAuth } from './auth'
import type { MenuGroup } from './menu'

export interface MenuConfig { hidden: string[]; labels: Record<string, string>; order: string[] }
export const EMPTY_MENU_CONFIG: MenuConfig = { hidden: [], labels: {}, order: [] }

/** Cambios al menú hechos en Administración › Menú de inicio (para todos los usuarios). */
export function useMenuConfig() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['menu-config'], enabled: !!user, staleTime: 5 * 60_000,
    queryFn: () => api<MenuConfig>('/menu-config'),
  }).data ?? EMPTY_MENU_CONFIG
}

/** Aplica ocultos y nombres. Administración › Menú de inicio nunca se oculta (para poder deshacer). */
export function applyMenuConfig(groups: MenuGroup[], cfg: MenuConfig): MenuGroup[] {
  const hidden = new Set(cfg.hidden.filter((p) => p !== '/admin/menu'))
  return groups.map((g) => ({
    ...g,
    items: g.items.filter((i) => !hidden.has(i.path)).map((i) => (cfg.labels[i.path] ? { ...i, label: cfg.labels[i.path] } : i)),
  }))
}
