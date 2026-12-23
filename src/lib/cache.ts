/**
 * Caché del navegador con criterio:
 * - Datos de catálogo (convenios, tiendas, categorías, formas de pago…) se guardan en este navegador para que
 *   las pantallas abran al instante; luego se actualizan solos en segundo plano (y por WebSocket si cambian).
 * - Datos personales o de dinero (socios, DNI, créditos, pagos, planillas, préstamos, comisiones) NUNCA se guardan:
 *   viven solo en memoria y se borran al cerrar sesión. La API además responde «Cache-Control: no-store».
 * - Lo guardado es por usuario, caduca a las 12 horas y se borra al cerrar sesión o si entra otro usuario.
 */
import { dehydrate, hydrate, type DehydratedState, type Query, type QueryClient } from '@tanstack/react-query'

const PREFIX = 'gnsis.cache.'
/** Pestañas abiertas de esta ventana (lib/tabs): se borran con la sesión. */
export const TABS_KEY = 'gnsis.tabs'
/** Último reporte de pagos (lib/processReport). */
export const REPORT_KEY = 'gnsis.lastProcessReport'
const dropReports = (s: Storage) => { for (const k of Object.keys(s)) if (k.startsWith(REPORT_KEY)) s.removeItem(k) }
try { dropReports(localStorage) } catch { /* sin almacenamiento */ } // versiones anteriores lo dejaban guardado en el equipo
const VERSION = 2 // 2: descarta «agreements» guardado con otra forma por Comisiones; súbelo si cambia la forma de los datos guardados
const MAX_AGE = 12 * 60 * 60_000

/** Consultas de catálogo que se pueden guardar (clave exacta). Cualquier otra consulta se queda solo en memoria. */
const SAFE: string[] = [
  '["agreements"]', '["stores"]', '["locations"]', '["payment-methods"]', '["currencies"]',
  '["categories"]', '["categories","tree"]', '["manufacturers"]', '["workcenters"]',
  '["voucherpacks"]', '["voucherpacks","current"]', '["tracking-templates"]',
  '["menu-config"]', '["occasions"]',
]
const isSafe = (q: Query, userId: number) => {
  const k = JSON.stringify(q.queryKey)
  return q.state.status === 'success' && (SAFE.includes(k) || k === JSON.stringify(['pins', userId]))
}
const keyFor = (userId: number) => `${PREFIX}${userId}`
/** Usuario cuya caché está cargada en memoria: volver a confirmar la misma sesión no debe borrar nada
 *  (si se borrara, las pantallas que ya están cargando datos se quedarían en «Cargando…»). */
let restoredFor: number | null = null

/** Borra todo lo guardado (todos los usuarios de este navegador). */
export function clearPersistedCache() {
  for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
}

/** Al entrar: borra la memoria del usuario anterior y recupera los catálogos guardados de este usuario. */
export function restoreCache(qc: QueryClient, userId: number) {
  if (restoredFor === userId) return
  restoredFor = userId
  qc.clear()
  for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && k !== keyFor(userId)) localStorage.removeItem(k)
  try {
    const raw = localStorage.getItem(keyFor(userId))
    if (!raw) return
    const saved = JSON.parse(raw) as { v: number; at: number; state: DehydratedState }
    if (saved.v !== VERSION || Date.now() - saved.at > MAX_AGE) { localStorage.removeItem(keyFor(userId)); return }
    hydrate(qc, saved.state)
  } catch {
    localStorage.removeItem(keyFor(userId))
  }
}

/** Mientras dure la sesión, guarda los catálogos cuando cambian (agrupado, como mucho cada 2 s). */
export function persistCache(qc: QueryClient, userId: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const save = () => {
    timer = undefined
    try {
      const state = dehydrate(qc, { shouldDehydrateQuery: (q) => isSafe(q, userId) })
      if (state.queries.length) localStorage.setItem(keyFor(userId), JSON.stringify({ v: VERSION, at: Date.now(), state }))
    } catch { /* sin espacio: no pasa nada, solo no se guarda */ }
  }
  const unsub = qc.getQueryCache().subscribe((e) => {
    if (e.type === 'updated' && e.action.type === 'success' && isSafe(e.query, userId) && !timer) timer = setTimeout(save, 2000)
  })
  return () => { unsub(); if (timer) { clearTimeout(timer); save() } }
}

/** Al cerrar sesión (o si la sesión vence): nada del usuario queda en memoria ni guardado. */
export function wipeCache(qc: QueryClient) {
  restoredFor = null
  qc.clear()
  clearPersistedCache()
  sessionStorage.removeItem(TABS_KEY)
  dropReports(sessionStorage)
}
