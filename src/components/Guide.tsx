import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from './ui'

/** `target` es el `data-tour` de lo que se ilumina; si no está a la vista (permiso, tamaño de pantalla), el paso se omite. */
export interface GuideStep { target?: string; title: string; text: ReactNode | ((mobile: boolean) => ReactNode) }

const GAP = 12
interface Hole { left: number; top: number; width: number; height: number }

/** Lo marcado que está a la vista: lo de pestañas ocultas no cuenta. */
export const findTarget = (target?: string) => target
  ? [...document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)].find((e) => e.getClientRects().length > 0)
  : undefined
const visible = (steps: GuideStep[]) => steps.filter((s) => !s.target || findTarget(s.target))

/** Ilumina una parte de la pantalla a la vez, con su explicación. Solo muestra: no llena ni registra nada. */
export default function Guide({ steps: all, onClose, startLabel, endActions }: {
  steps: GuideStep[]
  onClose: (completed: boolean) => void
  startLabel?: string // primer paso de bienvenida: «Saltar» y este botón
  endActions?: { stay: string; leave: string; onLeave: () => void } // qué hacer al terminar
}) {
  const [steps, setSteps] = useState(() => visible(all))
  const [i, setI] = useState(0)
  const [hole, setHole] = useState<Hole | null>(null)
  const [pos, setPos] = useState<CSSProperties>({ opacity: 0 })
  const box = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLButtonElement>(null)
  const step = steps[i]
  const last = i === steps.length - 1
  const mobile = window.innerWidth < 768

  // Tras la bienvenida se vuelve a mirar qué hay en pantalla: algo pudo terminar de cargar mientras se leía
  const next = () => {
    if (i === 0) setSteps(visible(all))
    setI(i + 1)
  }

  // Lugar del globo: al lado, debajo o encima de lo iluminado, siempre dentro de la ventana
  useLayoutEffect(() => {
    const el = findTarget(step.target)
    const scroller = el?.closest('main') ?? null
    const place = () => {
      const b = box.current
      if (!b) return
      const W = window.innerWidth, H = window.innerHeight, w = b.offsetWidth, h = b.offsetHeight
      const clamp = (v: number, max: number) => Math.max(GAP, Math.min(v, max - GAP))
      if (!el) { setHole(null); setPos({ left: (W - w) / 2, top: (H - h) / 2 }); return }
      if (scroller && getComputedStyle(el).position !== 'sticky') { // dentro de una pantalla: que se vea, con sitio para el globo
        const m = scroller.getBoundingClientRect(), t = el.getBoundingClientRect()
        if (t.top < m.top + 8 || t.bottom + h + 2 * GAP > m.bottom) scroller.scrollTop += t.top - m.top - 16
      }
      const r = el.getBoundingClientRect()
      const cut = { left: r.left - 4, top: r.top - 4, width: r.width + 8, height: r.height + 8 }
      const middle = clamp(r.left + r.width / 2 - w / 2, W - w)
      if (r.height > H / 2 && r.right + 2 * GAP + w < W) setPos({ left: r.right + GAP, top: clamp(r.top + 24, H - h) })
      else if (r.bottom + 2 * GAP + h < H) setPos({ left: middle, top: r.bottom + GAP })
      else if (r.top - 2 * GAP - h > 0) setPos({ left: middle, top: r.top - GAP - h })
      else { // más alto que el espacio que queda: se ilumina la parte de arriba y el globo va abajo
        const top = H - h - GAP
        cut.height = Math.max(40, top - GAP - cut.top)
        setPos({ left: middle, top })
      }
      setHole(cut)
    }
    place()
    window.addEventListener('resize', place)
    const grown = new ResizeObserver(place) // la pantalla sigue cargando: lo iluminado puede moverse
    if (scroller?.firstElementChild) grown.observe(scroller.firstElementChild)
    return () => { window.removeEventListener('resize', place); grown.disconnect() }
  }, [step])

  useEffect(() => { main.current?.focus({ preventScroll: true }) }, [i])

  // Mientras dura, lo de atrás no recibe el teclado ni el lector de pantalla
  useEffect(() => {
    const root = document.getElementById('root')
    const before = document.activeElement as HTMLElement | null
    root?.setAttribute('inert', '')
    return () => { root?.removeAttribute('inert'); if (before?.isConnected) before.focus({ preventScroll: true }) }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(false)
      else if (e.key === 'ArrowRight') { if (!last) next() }
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0))
      else if (!(e.ctrlKey || e.metaKey)) return
      e.stopImmediatePropagation() // los atajos del sistema (Ctrl K…) esperan
      if (e.key.toLowerCase() === 'k') e.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  return createPortal(
    <div className="fixed inset-0 z-[65] print:hidden">
      {hole
        ? <div key="luz" aria-hidden className="absolute rounded-xl ring-2 ring-brand-500 shadow-[0_0_0_9999px_rgb(0_0_0/0.62)] motion-safe:transition-all motion-safe:duration-300"
            style={hole} />
        : <div key="todo" aria-hidden className="absolute inset-0 bg-black/62" />}
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text"
        className="absolute w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-slate-200 bg-surface p-5 shadow-2xl motion-safe:transition-[left,top] motion-safe:duration-300" style={pos}>
        <button type="button" onClick={() => onClose(false)} aria-label="Cerrar la guía" className="absolute top-3 right-3 grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={17} /></button>
        <div aria-live="polite">
          <h2 id="tour-title" className="pr-9 text-base font-semibold text-slate-900">{step.title}</h2>
          <p id="tour-text" className="mt-1.5 text-sm leading-relaxed text-slate-600">{typeof step.text === 'function' ? step.text(mobile) : step.text}</p>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-xs text-slate-500 tabular-nums">{i + 1} de {steps.length}</span>
          {last && endActions
            ? <Button type="button" variant="ghost" onClick={() => onClose(true)}>{endActions.stay}</Button>
            : i > 0 ? <Button type="button" variant="ghost" onClick={() => setI(i - 1)}><ArrowLeft size={15} /> Atrás</Button>
            : startLabel && <Button type="button" variant="ghost" onClick={() => onClose(false)}>Saltar</Button>}
          <Button ref={main} type="button" onClick={() => { if (!last) next(); else { onClose(true); endActions?.onLeave() } }}>
            {last ? endActions?.leave ?? 'Terminar' : i === 0 && startLabel ? startLabel : <>Siguiente <ArrowRight size={15} /></>}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
