/** Apartados anclados por cada usuario, guardados en el servidor (le siguen en cualquier equipo). Salen en Inicio. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect } from 'react'
import { api } from './api'
import { useAuth } from './auth'
import { MENU, QUICK_ACTIONS, type MenuGroup } from './menu'

export const MAX_PINS = 12

/** Datos de un apartado para mostrarlo (nombre, módulo e icono). */
export function pinInfo(path: string): { label: string; group: string; icon: MenuGroup['icon'] } | undefined {
  for (const g of MENU) for (const i of g.items) if (i.path === path) return { label: i.label, group: g.label, icon: g.icon }
  const q = QUICK_ACTIONS.find((a) => a.path === path)
  if (q) {
    const g = MENU.find((m) => m.items.some((i) => path.startsWith(i.path) && i.path !== '/'))
    return { label: q.label, group: g?.label ?? 'Acción rápida', icon: g?.icon ?? MENU[0].icon }
  }
  return undefined
}

export function usePins() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const KEY = ['pins', user?.id]  // por usuario: otro que entre en este navegador ve los suyos
  const q = useQuery({
    queryKey: KEY,
    queryFn: () => api<{ data: string[] }>('/auth/pins').then((r) => r.data),
    enabled: !!user,
    staleTime: 5 * 60_000,
  })
  const pins = q.data ?? []
  const save = useMutation({
    mutationFn: (paths: string[]) => api<{ data: string[] }>('/auth/pins', { method: 'PUT', body: { paths } }).then((r) => r.data),
    onMutate: async (paths) => {
      await qc.cancelQueries({ queryKey: KEY })
      const before = qc.getQueryData<string[]>(KEY)
      qc.setQueryData(KEY, paths)  // se ve al instante; si falla se deshace
      return { before }
    },
    onError: (_e, _p, ctx) => qc.setQueryData(KEY, ctx?.before),
    onSuccess: (saved) => qc.setQueryData(KEY, saved),
  })

  // Una sola vez: pasa al servidor los anclados que quedaron guardados en este navegador
  const legacy = `gnsis.pins.${user?.id ?? 0}`
  useEffect(() => {
    if (!q.isSuccess || !user) return
    const raw = localStorage.getItem(legacy)
    if (raw === null) return
    localStorage.removeItem(legacy)
    try {
      const old = (JSON.parse(raw) as unknown[]).filter((x): x is string => typeof x === 'string')
      const merged = [...q.data, ...old.filter((p) => !q.data.includes(p))].slice(0, MAX_PINS)
      if (merged.length !== q.data.length) save.mutate(merged)
    } catch { /* dato viejo dañado: se descarta */ }
  }, [q.isSuccess]) // eslint-disable-line react-hooks/exhaustive-deps

  const current = () => qc.getQueryData<string[]>(KEY) ?? []
  const isPinned = useCallback((path: string) => pins.includes(path), [pins])
  const toggle = useCallback((path: string) => {
    const cur = current()
    if (cur.includes(path)) save.mutate(cur.filter((p) => p !== path))
    else if (cur.length < MAX_PINS) save.mutate([...cur, path])
  }, [save]) // eslint-disable-line react-hooks/exhaustive-deps
  const move = useCallback((path: string, dir: -1 | 1) => {
    const cur = [...current()]
    const i = cur.indexOf(path), j = i + dir
    if (i < 0 || j < 0 || j >= cur.length) return
    ;[cur[i], cur[j]] = [cur[j], cur[i]]
    save.mutate(cur)
  }, [save]) // eslint-disable-line react-hooks/exhaustive-deps
  return { pins, isPinned, toggle, move, full: pins.length >= MAX_PINS, loading: q.isPending }
}
