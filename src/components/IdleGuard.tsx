import { Clock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../lib/auth'
import { Button, Modal } from './ui'

/**
 * Cierre de sesión por inactividad: si nadie toca el sistema (mouse, teclado, toque, scroll) durante IDLE_MIN,
 * se cierra la sesión. Un minuto antes avisa con una cuenta regresiva. La actividad se comparte entre pestañas
 * (si trabajas en una, las otras no se cierran) y se revisa también al volver a la pestaña o al despertar el equipo.
 */
export const IDLE_MIN = 30
const WARN_S = 60
const KEY = 'gnsis.activity'
export const IDLE_FLAG = 'gnsis.idleLogout'

const now = () => Date.now()
const lastActivity = () => {
  const v = Number(localStorage.getItem(KEY))
  return Number.isFinite(v) && v > 0 ? v : now()
}

export default function IdleGuard() {
  const { logout } = useAuth()
  const [left, setLeft] = useState<number | null>(null) // segundos que faltan, mientras se muestra el aviso
  const lastWrite = useRef(0)

  useEffect(() => {
    const mark = () => {
      const t = now()
      if (t - lastWrite.current < 5000) return // como mucho cada 5 s
      lastWrite.current = t
      localStorage.setItem(KEY, String(t))
    }
    lastWrite.current = 0
    mark()
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, mark, { passive: true, capture: true }))

    const check = () => {
      const idle = (now() - lastActivity()) / 1000
      const limit = IDLE_MIN * 60
      if (idle >= limit) {
        sessionStorage.setItem(IDLE_FLAG, '1')
        logout()
      } else if (idle >= limit - WARN_S) {
        setLeft(Math.ceil(limit - idle))
      } else {
        setLeft(null)
      }
    }
    const timer = window.setInterval(check, 1000)
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      events.forEach((e) => window.removeEventListener(e, mark, { capture: true }))
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [logout])

  const stay = () => { lastWrite.current = 0; localStorage.setItem(KEY, String(now())); setLeft(null) }

  if (left === null) return null
  return (
    <Modal open title="¿Sigues ahí?" onClose={stay}
      footer={<>
        <Button variant="secondary" onClick={() => { sessionStorage.setItem(IDLE_FLAG, '1'); logout() }}>Cerrar sesión</Button>
        <Button onClick={stay}>Seguir conectado</Button>
      </>}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"><Clock size={20} /></span>
        <div className="text-sm">
          <p>Por seguridad, tu sesión se cerrará por inactividad en</p>
          <p className="my-1 text-2xl font-bold tabular-nums">{left} s</p>
          <p className="text-slate-500">Lo que no hayas guardado se perderá.</p>
        </div>
      </div>
    </Modal>
  )
}
