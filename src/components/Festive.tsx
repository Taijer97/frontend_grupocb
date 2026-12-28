import { Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { hideOccasion, previewOccasion, useOccasion, type ActiveOccasion, type OccasionTheme } from '../lib/occasions'

/* Adornos por fechas especiales (Administración › Fechas especiales): son discretos, no tapan nada
   (pointer-events: none) y respetan «reducir movimiento» del sistema. */

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/* ---------- Gorrito / detalle sobre el logo ---------- */
export function FestiveLogoBadge() {
  const { active } = useOccasion()
  if (!active) return null
  return <span aria-hidden className="pointer-events-none absolute -top-2.5 -left-2 z-10 drop-shadow-sm">{badge(active.theme)}</span>
}

function badge(theme: OccasionTheme) {
  switch (theme) {
    case 'navidad': // gorro navideño
      return (
        <svg width="26" height="22" viewBox="0 0 26 22">
          <path d="M3 17 C6 6 13 1 21 4 C18 6 17 9 18 13 Z" fill="#d62828" />
          <rect x="1" y="15" width="19" height="5" rx="2.5" fill="#fff" stroke="#e2e8f0" strokeWidth=".6" />
          <circle cx="21.5" cy="4.5" r="3" fill="#fff" stroke="#e2e8f0" strokeWidth=".6" />
        </svg>
      )
    case 'anio_nuevo': // gorro de fiesta
      return (
        <svg width="22" height="24" viewBox="0 0 22 24">
          <path d="M4 21 L11 3 L18 21 Z" fill="#f2b705" />
          <path d="M6.5 15 L15.5 15 M8.5 10 L13.5 10" stroke="#0f2a5c" strokeWidth="1.6" />
          <circle cx="11" cy="3" r="2.4" fill="#e11d48" />
          <path d="M3 21 Q11 24 19 21" stroke="#0f2a5c" strokeWidth="1.4" fill="none" />
        </svg>
      )
    case 'patrias': // banderita del Perú
      return (
        <svg width="22" height="22" viewBox="0 0 22 22">
          <line x1="3" y1="2" x2="3" y2="21" stroke="#64748b" strokeWidth="1.4" />
          <rect x="3.7" y="3" width="5" height="9" fill="#d91023" /><rect x="8.7" y="3" width="5" height="9" fill="#fff" />
          <rect x="13.7" y="3" width="5" height="9" fill="#d91023" />
          <rect x="3.7" y="3" width="15" height="9" fill="none" stroke="#e2e8f0" strokeWidth=".5" />
        </svg>
      )
    case 'corazones':
      return <svg width="20" height="18" viewBox="0 0 20 18"><path d="M10 17 C-4 8 3 -2 10 4 C17 -2 24 8 10 17 Z" fill="#e11d48" /></svg>
    case 'flores':
      return (
        <svg width="20" height="20" viewBox="0 0 20 20">
          {[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="10" cy="5" rx="3.2" ry="4.6" fill="#f472b6" transform={`rotate(${r} 10 10)`} />)}
          <circle cx="10" cy="10" r="2.6" fill="#fbbf24" />
        </svg>
      )
    default:
      return <Sparkles size={18} className="text-amber-500" fill="currentColor" />
  }
}

/* ---------- Guirnalda bajo la barra superior ---------- */
const STRIP: Record<OccasionTheme, string[]> = {
  navidad: ['#d62828', '#f2b705', '#16a34a', '#2563eb'],
  anio_nuevo: ['#f2b705', '#cbd5e1', '#f2b705', '#e11d48'],
  patrias: ['#d91023', '#ffffff'],
  corazones: ['#e11d48', '#fb7185'],
  flores: ['#f472b6', '#fbbf24', '#a78bfa'],
  fiesta: ['#2563eb', '#f2b705', '#16a34a', '#e11d48', '#a855f7'],
}

export function FestiveStrip() {
  const { active } = useOccasion()
  if (!active) return null
  const colors = STRIP[active.theme]
  const bulbs = active.theme === 'navidad' || active.theme === 'anio_nuevo'
  const n = 60
  return (
    <div aria-hidden className="festive-strip pointer-events-none absolute inset-x-0 -bottom-[0.5625rem] z-20 h-[0.875rem] overflow-hidden">
      <svg width="100%" height="14" preserveAspectRatio="none" viewBox={`0 0 ${n * 24} 14`}>
        {bulbs && <path d={Array.from({ length: n }, (_, i) => `${i ? '' : 'M0 2 '}Q${i * 24 + 12} 7 ${(i + 1) * 24} 2`).join(' ')} stroke="#475569" strokeWidth="1" fill="none" opacity=".5" />}
        {Array.from({ length: n }, (_, i) => {
          const c = colors[i % colors.length]
          const x = i * 24 + 12
          return bulbs
            ? <ellipse key={i} cx={x} cy="8.5" rx="2.6" ry="3.6" fill={c} className="festive-bulb" style={{ animationDelay: `${(i % 4) * 0.45}s` }} />
            : <path key={i} d={`M${x - 10} 0 L${x + 10} 0 L${x} 13 Z`} fill={c} stroke="#cbd5e1" strokeWidth=".5" />
        })}
      </svg>
    </div>
  )
}

/* ---------- Partículas: nieve, confeti, corazones, pétalos (unos segundos, una vez por sesión) ---------- */
export function FestiveParticles() {
  const { active } = useOccasion()
  const ref = useRef<HTMLCanvasElement>(null)
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!active || reduceMotion()) return
    const id = `${active.key}:${active.start}`
    if (sessionStorage.getItem('festive.played') === id) return
    sessionStorage.setItem('festive.played', id)
    setShow(true)
  }, [active])

  useEffect(() => {
    if (!show || !active) return
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const dpr = window.devicePixelRatio || 1
    const resize = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    resize(); addEventListener('resize', resize)
    const theme = active.theme
    const colors = STRIP[theme].filter((c) => c !== '#ffffff')
    const count = theme === 'navidad' ? 70 : 55
    const parts = Array.from({ length: count }, () => ({
      x: Math.random() * innerWidth, y: (Math.random() - (theme === 'navidad' ? 0.25 : 0.6)) * innerHeight,
      r: theme === 'navidad' ? 1.5 + Math.random() * 2.5 : 4 + Math.random() * 4,
      vy: theme === 'navidad' ? 0.5 + Math.random() * 0.9 : 1.2 + Math.random() * 1.6,
      vx: (Math.random() - 0.5) * 0.6, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.15,
      c: colors[Math.floor(Math.random() * colors.length)],
    }))
    const dark = document.documentElement.classList.contains('dark')
    const until = performance.now() + 9000
    let raf = 0
    const tick = (t: number) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight)
      const fade = Math.max(0, Math.min(1, (until - t) / 1500))
      ctx.globalAlpha = fade
      for (const p of parts) {
        p.y += p.vy; p.x += p.vx + Math.sin(p.a) * 0.4; p.a += p.va
        if (p.y > innerHeight + 20 && t < until - 2500) { p.y = -10; p.x = Math.random() * innerWidth }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a)
        if (theme === 'navidad') {
          ctx.fillStyle = dark ? 'rgba(255,255,255,.85)' : 'rgba(148,163,184,.75)'
          ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.28); ctx.fill()
        } else if (theme === 'corazones') {
          ctx.fillStyle = p.c; ctx.scale(p.r / 8, p.r / 8)
          ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-12, -2, -4, -10, 0, -4); ctx.bezierCurveTo(4, -10, 12, -2, 0, 6); ctx.fill()
        } else if (theme === 'flores') {
          ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, p.r * 0.6, p.r, 0, 0, 6.28); ctx.fill()
        } else {
          ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2)
        }
        ctx.restore()
      }
      if (fade > 0) raf = requestAnimationFrame(tick)
      else setShow(false)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize) }
  }, [show, active])

  return show && active ? <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" /> : null
}

/* ---------- Saludo en el Inicio ---------- */
const BANNER: Record<OccasionTheme, { bg: string; emoji: string }> = {
  navidad: { bg: 'from-red-600 via-red-500 to-emerald-600', emoji: '🎄' },
  anio_nuevo: { bg: 'from-[#0f2a5c] via-[#1a3f86] to-amber-500', emoji: '🎆' },
  patrias: { bg: 'from-[#d91023] via-rose-500 to-[#d91023]', emoji: '🎉' },
  corazones: { bg: 'from-rose-600 to-pink-500', emoji: '❤️' },
  flores: { bg: 'from-pink-500 to-violet-500', emoji: '💐' },
  fiesta: { bg: 'from-brand-600 to-sky-500', emoji: '🎉' },
}

export function FestiveBanner({ name }: { name?: string }) {
  const { active, preview } = useOccasion()
  const [closed, setClosed] = useState<string | null>(() => sessionStorage.getItem('festive.bannerClosed'))
  if (!active || closed === `${active.key}:${active.start}`) return null
  const b = BANNER[active.theme]
  const close = () => { const id = `${active.key}:${active.start}`; sessionStorage.setItem('festive.bannerClosed', id); setClosed(id) }
  return (
    <div className={`relative mb-5 overflow-hidden rounded-xl bg-gradient-to-r ${b.bg} px-5 py-4 text-white shadow-card`}>
      {active.theme === 'patrias' && <div aria-hidden className="absolute inset-y-0 left-1/3 w-1/3 bg-white/15" />}
      <div className="relative flex items-center gap-4">
        <span className="text-3xl leading-none" aria-hidden>{b.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{greetingFor(active)}{name ? `, ${name}` : ''}!</p>
          {active.message && <p className="mt-0.5 text-sm text-white/90">{active.message}</p>}
        </div>
        {preview ? (
          <button onClick={() => previewOccasion(null)} className="shrink-0 rounded-lg bg-white/20 px-3 py-1.5 text-xs font-medium hover:bg-white/30">Salir de la vista previa</button>
        ) : (
          <button onClick={() => hideOccasion(active)} className="hidden shrink-0 rounded-lg px-2 py-1 text-xs text-white/85 underline-offset-2 hover:underline sm:block">Ocultar adornos</button>
        )}
        <button onClick={close} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-white/20" aria-label="Cerrar saludo"><X size={16} /></button>
      </div>
    </div>
  )
}

function greetingFor(a: ActiveOccasion) {
  switch (a.key) {
    case 'navidad': return '¡Feliz Navidad'
    case 'anio_nuevo': return `¡Feliz Año ${a.end.slice(0, 4)}`
    case 'patrias': return '¡Felices Fiestas Patrias'
    default: return `¡Feliz ${a.name}`
  }
}
