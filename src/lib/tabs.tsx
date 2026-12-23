/**
 * Pestañas del sistema: una por pantalla (ruta). Cada una sigue montada mientras está abierta, así que conserva lo
 * escrito, los filtros y la posición; las que no se ven quedan en pausa (`Activity`: sin consultas ni teclado).
 * La dirección del navegador manda: visitar una ruta abre su pestaña o vuelve a la que ya estaba.
 */
import { createContext, useCallback, useContext, useEffect, useId, useReducer, useRef } from 'react'
import { useNavigate, type Location, type NavigationType } from 'react-router-dom'
import { TABS_KEY } from './cache'
import { MENU, titleFor } from './menu'

export const MAX_TABS = 10

export interface Tab {
  path: string
  search: string
  id: number // cambia si la pantalla debe empezar de nuevo
  mounted: boolean // las recuperadas al recargar no se cargan hasta visitarlas
  used: number
  pinned: boolean
  dirty: boolean
  closing?: boolean // se quita apenas se muestre otra
}

interface State { tabs: Tab[]; active: string; tick: number; loc: Location; evicted: { path: string; tick: number } | null }

type Action =
  | { type: 'visit'; loc: Location; nav: NavigationType }
  | { type: 'close'; paths: string[] }
  | { type: 'pin'; path: string }
  | { type: 'move'; path: string; over: string }
  | { type: 'dirty'; path: string; dirty: boolean }

/** Parámetros que estas pantallas solo leen al abrirse: si un enlace los trae, la pantalla empieza de nuevo. */
const READ_ON_OPEN: Record<string, string[]> = {
  '/creditos': ['estado'], '/compras/stock': ['ubicacion'], '/stock/trazabilidad': ['q'], '/gastos': ['q'],
}

const clean = (p: string) => p.replace(/\/+$/, '') || '/'
/** Inicio primero, luego las fijadas; dentro de cada grupo, el orden del usuario. */
const arrange = (tabs: Tab[]) => {
  const rank = (t: Tab) => (t.path === '/' ? 0 : t.pinned ? 1 : 2)
  return [...tabs].sort((a, b) => rank(a) - rank(b))
}

function visit(s: State, loc: Location, nav: NavigationType): State {
  const path = clean(loc.pathname)
  const tick = s.tick + 1
  const switching = path !== s.active
  let tabs = s.tabs.filter((t) => !t.closing || t.path === path)
  const cur = tabs.find((t) => t.path === path)
  if (!cur) {
    tabs = arrange([...tabs, { path, search: loc.search, id: tick, mounted: true, used: tick, pinned: false, dirty: false }])
  } else {
    // Volver por el menú (sin parámetros) deja la pantalla como estaba; Atrás/Adelante y los enlaces mandan los suyos
    const clear = (loc.state as { clean?: boolean } | null)?.clean // las guías abren la pantalla sin fichas ni filtros
    const search = switching && nav !== 'POP' && !loc.search && !clear ? cur.search : loc.search
    const params = new URLSearchParams(search)
    const restart = switching && cur.mounted && search !== cur.search && (READ_ON_OPEN[path] ?? []).some((k) => params.has(k))
    tabs = tabs.map((t) => (t !== cur ? t
      : { ...t, search, mounted: true, used: tick, closing: false, ...(restart ? { id: tick, dirty: false } : {}) }))
  }
  // Más de MAX_TABS: se cierra la que lleva más tiempo sin usarse, nunca una fijada ni con datos sin guardar
  let evicted = s.evicted
  if (!cur && tabs.length - 1 > MAX_TABS) {
    const old = tabs.filter((t) => t.path !== '/' && t.path !== path && !t.pinned && !t.dirty).sort((a, b) => a.used - b.used)[0]
    if (old) {
      tabs = tabs.filter((t) => t !== old)
      evicted = { path: old.path, tick }
    }
  }
  return { tabs, active: path, tick, loc, evicted }
}

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'visit': return visit(s, a.loc, a.nav)
    case 'close': return {
      ...s,
      tabs: s.tabs.filter((t) => t.path === s.active || !a.paths.includes(t.path))
        .map((t) => (a.paths.includes(t.path) ? { ...t, closing: true, dirty: false } : t)),
    }
    case 'pin': return { ...s, tabs: arrange(s.tabs.map((t) => (t.path === a.path ? { ...t, pinned: !t.pinned } : t))) }
    case 'move': {
      const from = s.tabs.findIndex((t) => t.path === a.path)
      const to = s.tabs.findIndex((t) => t.path === a.over)
      if (from < 0 || to < 0 || from === to) return s
      const tabs = [...s.tabs]
      tabs.splice(to, 0, ...tabs.splice(from, 1))
      return { ...s, tabs: arrange(tabs) }
    }
    case 'dirty': {
      const t = s.tabs.find((x) => x.path === a.path)
      if (!t || t.dirty === a.dirty || t.closing) return s
      return { ...s, tabs: s.tabs.map((x) => (x === t ? { ...x, dirty: a.dirty } : x)) }
    }
  }
}

/* Al recargar vuelven las pestañas (sin lo escrito). Se borran al cerrar sesión; las fijadas quedan por usuario. */
const pinsKey = (user: number) => `gnsis.tabs.pinned.${user}`
const isPath = (x: unknown): x is string => typeof x === 'string' && x.startsWith('/') && x !== '/'

function load(user: number): Tab[] {
  const make = (path: string, search: string, pinned: boolean): Tab => ({ path, search, id: 0, mounted: false, used: 0, pinned, dirty: false })
  const tabs = [make('/', '', false)]
  const add = (path: unknown, search: unknown, pinned: boolean) => {
    if (isPath(path) && !tabs.some((t) => t.path === path)) tabs.push(make(path, typeof search === 'string' ? search : '', pinned))
  }
  try {
    const pins = JSON.parse(localStorage.getItem(pinsKey(user)) ?? '[]') as unknown[]
    const saved = JSON.parse(sessionStorage.getItem(TABS_KEY) ?? 'null') as { user: number; tabs: [string, string][] } | null
    if (saved?.user === user) for (const [p, q] of saved.tabs) add(p, q, pins.includes(p))
    for (const p of pins) add(p, '', true)
  } catch { /* guardado ilegible: se empieza solo con Inicio */ }
  return arrange(tabs).map((t, i) => ({ ...t, id: i + 1 }))
}

export function useTabsState(location: Location, nav: NavigationType, user: number) {
  const navigate = useNavigate()
  const [state, dispatch] = useReducer(reducer, null, () => {
    const tabs = load(user)
    return visit({ tabs, active: '', tick: tabs.length + 1, loc: location, evicted: null }, location, 'POP' as NavigationType)
  })
  if (state.loc !== location) dispatch({ type: 'visit', loc: location, nav })
  const { tabs, active } = state

  // Si al volver se recuperaron los parámetros de la pantalla, la dirección del navegador los muestra también
  const search = tabs.find((t) => t.path === active)?.search ?? ''
  useEffect(() => {
    if (search !== location.search) navigate({ pathname: active, search }, { replace: true })
  }, [location]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const open = tabs.filter((t) => t.path !== '/' && !t.closing)
    sessionStorage.setItem(TABS_KEY, JSON.stringify({ user, tabs: open.map((t) => [t.path, t.search]) }))
    localStorage.setItem(pinsKey(user), JSON.stringify(open.filter((t) => t.pinned).map((t) => t.path)))
  }, [tabs, user])

  // Cerrar o recargar el navegador avisa aunque lo pendiente esté en una pestaña que no se ve
  const anyDirty = tabs.some((t) => t.dirty)
  useEffect(() => {
    if (!anyDirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [anyDirty])

  const go = useCallback((t: { path: string; search: string }) => navigate({ pathname: t.path, search: t.search }), [navigate])

  /** Cierra sin preguntar; si se cierra la actual, pasa a la de al lado. */
  const close = (paths: string[]) => {
    dispatch({ type: 'close', paths })
    if (!paths.includes(active)) return
    const i = tabs.findIndex((t) => t.path === active)
    const stays = (t: Tab) => !paths.includes(t.path)
    go(tabs.slice(i + 1).find(stays) ?? tabs.slice(0, i).reverse().find(stays) ?? { path: '/', search: '' })
  }

  // Una pestaña que se oculta no deja de tener datos sin guardar: solo cuenta lo que avisa la que está a la vista
  const shown = useRef(active)
  shown.current = active
  const sources = useRef(new Map<string, Set<string>>()) // una pantalla puede tener varios: el formulario y sus ventanas
  const report = useCallback((path: string, source: string, dirty: boolean, leaving: boolean) => {
    if (leaving && shown.current !== path) return
    const set = sources.current.get(path) ?? new Set<string>()
    sources.current.set(path, set)
    if (dirty) set.add(source)
    else set.delete(source)
    dispatch({ type: 'dirty', path, dirty: set.size > 0 })
  }, [])
  /** Al mostrarse, la pantalla vuelve a decir qué tiene sin guardar: primero se olvida lo anterior y luego se anota. */
  const recheck = useCallback((path: string, step: 'start' | 'end') => {
    if (step === 'start') sources.current.delete(path)
    else dispatch({ type: 'dirty', path, dirty: (sources.current.get(path)?.size ?? 0) > 0 })
  }, [])
  useEffect(() => {
    for (const p of sources.current.keys()) if (!tabs.some((t) => t.path === p)) sources.current.delete(p)
  }, [tabs])
  /** Tras registrar: abre lo creado y cierra el formulario, para que no se envíe dos veces. */
  const leave = useCallback((path: string, to: string) => {
    dispatch({ type: 'close', paths: [path] })
    navigate(to)
  }, [navigate])

  return {
    tabs, active, evicted: state.evicted, go, close, report, recheck, leave,
    pin: (path: string) => dispatch({ type: 'pin', path }),
    move: (path: string, over: string) => dispatch({ type: 'move', path, over }),
  }
}
export type TabsState = ReturnType<typeof useTabsState>

/** Nombre de cada pestaña; si dos pantallas se llaman igual, se agrega su módulo. */
export function tabTitles(tabs: Tab[]): Map<string, string> {
  const base = tabs.map((t) => titleFor(t.path) ?? 'Página')
  return new Map(tabs.map((t, i) => {
    const group = MENU.find((g) => g.items.some((x) => x.path === t.path))?.label
    return [t.path, base.filter((b) => b === base[i]).length > 1 && group ? `${group} · ${base[i]}` : base[i]]
  }))
}

/* Lo que una pantalla puede pedirle a su pestaña */
export interface TabHandle { path: string; report: TabsState['report']; leave: TabsState['leave'] }
export const TabContext = createContext<TabHandle | null>(null)

/** Marca la pestaña con datos sin guardar (punto amarillo y aviso al cerrarla). */
export function useTabDirty(dirty: boolean) {
  const tab = useContext(TabContext)
  const id = useId()
  useEffect(() => {
    if (!tab || !dirty) return
    tab.report(tab.path, id, true, false)
    return () => tab.report(tab.path, id, false, true)
  }, [tab, dirty, id])
}

/** Ir a otra pantalla cerrando esta pestaña (al terminar un registro). */
export function useLeaveTab() {
  const tab = useContext(TabContext)
  const navigate = useNavigate()
  return useCallback((to: string) => (tab ? tab.leave(tab.path, to) : navigate(to)), [tab, navigate])
}
