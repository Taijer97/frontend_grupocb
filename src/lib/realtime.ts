/** Conexión en tiempo real con la API (WebSocket /api/ws).
 *
 * - «invalidate»: otro usuario (u otra pestaña) cambió datos → se vuelven a pedir esas consultas si están en pantalla.
 * - «notification»: aviso para la campanita; se muestra también como toast.
 * Se reconecta sola (espera creciente hasta 30 s) y, al volver, refresca lo que esté en pantalla por si se perdió algo. */
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
import { tokenStore } from './api'
import { toast } from './toast'

export type LiveStatus = 'connecting' | 'live' | 'offline'
export interface LiveNotification { id: string; at: string; title: string; body: string; link: string | null; tone: 'info' | 'ok' | 'warn' | 'bad'; exclude?: number[] }

let status: LiveStatus = 'offline'
let mode = ''
const listeners = new Set<() => void>()
const setStatus = (s: LiveStatus, m = mode) => { status = s; mode = m; listeners.forEach((l) => l()) }

export function useLiveStatus() {
  const s = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => status)
  return { status: s, mode }
}

function connect(qc: QueryClient, userId: number) {
  let ws: WebSocket | null = null
  let stopped = false
  let retry = 0
  let wasLive = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let ping: ReturnType<typeof setInterval> | undefined
  let pending = new Set<string>()
  let flush: ReturnType<typeof setTimeout> | undefined

  const invalidate = (keys: string[]) => {
    keys.forEach((k) => pending.add(k))
    clearTimeout(flush)
    // se juntan los eventos de ~0.4 s para no pedir lo mismo varias veces
    flush = setTimeout(() => {
      const keys = pending
      pending = new Set()
      qc.invalidateQueries({ predicate: (q) => keys.has(String(q.queryKey[0])) })
    }, 400)
  }

  const open = () => {
    const token = tokenStore.get()
    if (stopped || !token) return
    setStatus('connecting')
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`)
    ws.onopen = () => ws?.send(JSON.stringify({ type: 'auth', token }))
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      if (msg.type === 'ready') {
        retry = 0
        setStatus('live', msg.mode)
        if (wasLive) {  // pudo perderse algo mientras no hubo conexión
          window.dispatchEvent(new Event('gnsis:perms'))
          qc.invalidateQueries()
        }
        wasLive = true
        clearInterval(ping)
        ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send('{"type":"ping"}'), 25_000)
      } else if (msg.type === 'invalidate') {
        if (msg.keys.includes('perms')) window.dispatchEvent(new Event('gnsis:perms')) // cambiaron roles o accesos
        // los cambios propios ya los refresca la pantalla que los hizo
        if (msg.by_id !== userId) invalidate(msg.keys)
      } else if (msg.type === 'notification') {
        const n = msg as LiveNotification
        qc.invalidateQueries({ queryKey: ['notifications'] })
        if (n.exclude?.includes(userId)) return  // aviso de una acción propia: queda en la campanita, sin ventana
        const show = n.tone === 'ok' ? toast.success : n.tone === 'bad' ? toast.error : toast.info
        show(n.title, n.body || undefined)
      }
    }
    ws.onclose = (e) => {
      clearInterval(ping)
      ws = null
      if (stopped) return
      setStatus('offline')
      if (e.code === 4401) return  // sesión vencida: el resto de la app ya lleva al login
      retry += 1
      timer = setTimeout(open, Math.min(30_000, 1000 * 2 ** Math.min(retry, 5)))
    }
  }

  open()
  return () => {
    stopped = true
    clearTimeout(timer)
    clearTimeout(flush)
    clearInterval(ping)
    ws?.close()
    setStatus('offline')
  }
}

/** Mantiene la conexión mientras haya sesión (se usa una vez, en el Layout). */
export function useRealtime(userId: number | undefined) {
  const qc = useQueryClient()
  useEffect(() => (userId ? connect(qc, userId) : undefined), [qc, userId])
}
