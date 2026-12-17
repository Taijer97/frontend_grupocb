import { useQuery } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { api } from './api'
import { useAuth } from './auth'

export type OccasionTheme = 'navidad' | 'anio_nuevo' | 'patrias' | 'corazones' | 'fiesta' | 'flores'
export type OccasionMode = 'auto' | 'on' | 'off'

export interface Occasion {
  key: string; name: string; theme: OccasionTheme; start: string | null; end: string | null
  mode: OccasionMode; message: string; custom: boolean
}
export interface ActiveOccasion { key: string; name: string; theme: OccasionTheme; message: string; start: string; end: string }
export interface OccasionsConfig { enabled: boolean; items: Occasion[] }
export interface OccasionsOut extends OccasionsConfig { active: ActiveOccasion | null; dates: Record<string, [string, string]> }

export const THEMES: { value: OccasionTheme; label: string; emoji: string; hint: string }[] = [
  { value: 'navidad', label: 'Navidad', emoji: '🎄', hint: 'Gorro navideño, luces y nieve' },
  { value: 'anio_nuevo', label: 'Año Nuevo', emoji: '🎆', hint: 'Gorro de fiesta, luces doradas y confeti' },
  { value: 'patrias', label: 'Patrias', emoji: '🎌', hint: 'Banderita y banderines rojo y blanco' },
  { value: 'corazones', label: 'Corazones', emoji: '❤️', hint: 'Corazones' },
  { value: 'flores', label: 'Flores', emoji: '💐', hint: 'Flores y pétalos' },
  { value: 'fiesta', label: 'Fiesta', emoji: '🎉', hint: 'Banderines y confeti de colores' },
]

/* Preferencias de este navegador: ocultar adornos de una fecha, y la vista previa del administrador. */
const HIDE = 'festive.hidden'
const PREVIEW = 'festive.preview'
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l) }
const read = () => `${localStorage.getItem(HIDE) ?? ''}|${sessionStorage.getItem(PREVIEW) ?? ''}`

/** Una fecha se oculta por año: el próximo año vuelve a aparecer. */
const hideId = (a: ActiveOccasion) => `${a.key}:${a.start.slice(0, 4)}`

export function hideOccasion(a: ActiveOccasion) { localStorage.setItem(HIDE, hideId(a)); emit() }
export function showOccasionAgain() { localStorage.removeItem(HIDE); emit() }
export function previewOccasion(a: ActiveOccasion | null) {
  if (a) sessionStorage.setItem(PREVIEW, JSON.stringify(a))
  else sessionStorage.removeItem(PREVIEW)
  sessionStorage.removeItem('festive.played')
  emit()
}

export function useOccasionsData() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['occasions'], enabled: !!user, staleTime: 30 * 60_000,
    queryFn: () => api<OccasionsOut>('/occasions'),
  })
}

/** La fecha especial que se celebra hoy (o la vista previa), salvo que el usuario haya ocultado los adornos. */
export function useOccasion(): { active: ActiveOccasion | null; hidden: ActiveOccasion | null; preview: boolean } {
  useSyncExternalStore(subscribe, read)
  const data = useOccasionsData().data
  let preview: ActiveOccasion | null = null
  try { preview = JSON.parse(sessionStorage.getItem(PREVIEW) ?? 'null') } catch { /* vacío */ }
  const active = preview ?? data?.active ?? null
  if (!active) return { active: null, hidden: null, preview: false }
  if (!preview && localStorage.getItem(HIDE) === hideId(active)) return { active: null, hidden: active, preview: false }
  return { active, hidden: null, preview: !!preview }
}
