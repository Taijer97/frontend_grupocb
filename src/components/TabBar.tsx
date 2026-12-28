import { Activity, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Home, Pin, PinOff, X } from 'lucide-react'
import { Link, Routes, UNSAFE_LocationContext as LocationContext, type NavigationType } from 'react-router-dom'
import { TabContext, tabTitles, type Tab, type TabHandle, type TabsState } from '../lib/tabs'
import { Button, Modal } from './ui'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/**
 * Contenido de una pestaña. Tiene su propia dirección fija, así las que no se ven no se redibujan al navegar en otra;
 * oculta, `Activity` conserva lo escrito y pausa sus consultas y atajos de teclado.
 */
export const TabPane = memo(function TabPane({ path, search, active, allowed, routes, denied, report, recheck, leave }: {
  path: string; search: string; active: boolean; allowed: boolean; routes: ReactNode; denied: ReactNode
  report: TabHandle['report']; recheck: TabsState['recheck']; leave: TabHandle['leave']
}) {
  const location = useMemo(() => ({
    location: { pathname: path, search, hash: '', state: null, key: 'default' }, navigationType: 'POP' as NavigationType,
  }), [path, search])
  // Orden de React: estos dos efectos corren antes y después que los de la pantalla
  useLayoutEffect(() => { if (active) recheck(path, 'start') }, [active, path, recheck])
  useEffect(() => { if (active) recheck(path, 'end') }, [active, path, recheck])
  const handle = useMemo(() => ({ path, report, leave }), [path, report, leave])
  return (
    <Activity mode={active ? 'visible' : 'hidden'}>
      <LocationContext.Provider value={location}>
        <TabContext.Provider value={handle}>
          <div>{allowed ? <Routes>{routes}</Routes> : denied}</div>
        </TabContext.Provider>
      </LocationContext.Provider>
    </Activity>
  )
})

const Dot = () => <span className="size-2 shrink-0 rounded-full bg-amber-400" role="img" aria-label="Datos sin guardar" title="Tiene datos sin guardar" />

/** Cierre con aviso si alguna pestaña tiene datos sin guardar. */
export function useCloseTabs(state: TabsState) {
  const [asking, setAsking] = useState<string[] | null>(null)
  const titles = tabTitles(state.tabs)
  const request = (paths: string[]) => {
    if (!paths.length) return
    if (state.tabs.some((t) => t.dirty && paths.includes(t.path))) setAsking(paths)
    else state.close(paths)
  }
  const dirty = state.tabs.filter((t) => t.dirty && asking?.includes(t.path))
  const dialog = (
    <Modal title="Hay datos sin guardar" open={asking !== null} onClose={() => setAsking(null)} footer={<>
      <Button variant="secondary" autoFocus onClick={() => setAsking(null)}>Seguir editando</Button>
      <Button variant="danger" onClick={() => { if (asking) state.close(asking); setAsking(null) }}>Cerrar sin guardar</Button>
    </>}>
      <p className="text-sm text-slate-600">
        {dirty.length === 1 ? <>Si cierras <b>{titles.get(dirty[0].path)}</b>, se pierde lo que escribiste.</> : 'Si cierras estas pestañas, se pierde lo que escribiste en:'}
      </p>
      {dirty.length > 1 && <ul className="mt-2 list-disc pl-5 text-sm text-slate-600">{dirty.map((t) => <li key={t.path}>{titles.get(t.path)}</li>)}</ul>}
    </Modal>
  )
  return { request, dialog }
}

/** Barra de pestañas de la computadora, bajo la cabecera. */
export default function TabBar({ state, onClose }: { state: TabsState; onClose: (paths: string[]) => void }) {
  const { tabs, active, go, pin, move } = state
  const titles = tabTitles(tabs)
  const home = tabs[0]
  const open = tabs.slice(1).filter((t) => !t.closing)
  const [menu, setMenu] = useState<{ path?: string; x: number; y: number } | null>(null)
  const drag = useRef<string | null>(null)
  const strip = useRef<HTMLUListElement>(null)

  useEffect(() => {
    strip.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, tabs.length])

  useEffect(() => {
    if (!menu) return
    const away = (e: Event) => { if (!(e.target as Element | null)?.closest?.('[data-tab-menu]')) setMenu(null) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null) }
    window.addEventListener('mousedown', away)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', away)
    return () => { window.removeEventListener('mousedown', away); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', away) }
  }, [menu])

  const target = open.find((t) => t.path === menu?.path)
  /** «Cerrar todas» y «las demás» respetan las fijadas. */
  const loose = open.filter((t) => !t.pinned && t !== target).map((t) => t.path)
  const pick = (run: () => void) => () => { setMenu(null); run() }
  const row = 'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-40'

  return (
    <nav data-tour="tabs" aria-label="Pestañas abiertas" className="hidden h-10 shrink-0 items-end gap-0.5 border-b border-slate-200 bg-slate-100 px-2 md:flex print:hidden">
      <button type="button" onClick={() => go(home)} aria-current={active === '/' ? 'page' : undefined} aria-label="Inicio" title="Inicio"
        className={cx(tabCls(active === '/'), 'px-3')}>
        <Home size={16} />
      </button>
      <ul ref={strip} className="flex h-full min-w-0 flex-1 items-end gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {open.map((t) => {
          const title = titles.get(t.path)!
          return (
            <li key={t.path} draggable className="group/tab relative flex max-w-60 min-w-36 shrink"
              onDragStart={(e) => { drag.current = t.path; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', title) }}
              onDragOver={(e) => { if (!drag.current) return; e.preventDefault(); if (drag.current !== t.path) move(drag.current, t.path) }}
              onDrop={(e) => e.preventDefault()}
              onDragEnd={() => { drag.current = null }}
              onMouseDown={(e) => { if (e.button === 1) e.preventDefault() }}
              onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); onClose([t.path]) } }}
              onContextMenu={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ path: t.path, x: e.clientX || r.left, y: e.clientY || r.bottom }) }}>
              <button type="button" onClick={() => go(t)} aria-current={active === t.path ? 'page' : undefined} title={title}
                className={cx(tabCls(active === t.path), 'w-full min-w-0 pl-3', t.pinned ? 'pr-3' : 'pr-8')}>
                {t.pinned && <Pin size={13} className="shrink-0 text-slate-400" aria-label="Fijada" />}
                {t.dirty && <Dot />}
                <span className="truncate">{title}</span>
              </button>
              {!t.pinned && (
                <button type="button" onClick={() => onClose([t.path])} aria-label={`Cerrar ${title}`} title="Cerrar"
                  className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700">
                  <X size={13} />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {open.length > 0 && (
        <button type="button" data-tab-menu aria-haspopup="menu" aria-expanded={!!menu && !menu.path} aria-label="Ver todas las pestañas" title="Ver todas las pestañas"
          className="mb-1 flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-slate-200 hover:text-slate-800"
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu(menu && !menu.path ? null : { x: r.right, y: r.bottom + 4 }) }}>
          {open.length} <ChevronDown size={14} />
        </button>
      )}

      {menu && (
        <div role="menu" data-tab-menu className="pop-in fixed z-40 w-64 rounded-xl border border-slate-200 bg-surface p-1.5 shadow-lg"
          style={{ top: menu.y, left: Math.max(8, Math.min(menu.path ? menu.x : menu.x - 256, window.innerWidth - 264)) }}>
          {target ? <>
            <button role="menuitem" type="button" className={row} onClick={pick(() => pin(target.path))}>
              {target.pinned ? <><PinOff size={15} /> Soltar pestaña</> : <><Pin size={15} /> Fijar pestaña</>}
            </button>
            <button role="menuitem" type="button" className={row} onClick={pick(() => onClose([target.path]))}><X size={15} /> Cerrar</button>
            <button role="menuitem" type="button" className={row} disabled={!loose.length} onClick={pick(() => onClose(loose))}>
              <span className="w-[0.9375rem]" /> Cerrar las demás
            </button>
          </> : (
            <div className="max-h-[60vh] overflow-y-auto">
              {open.map((t) => (
                <button key={t.path} role="menuitem" type="button" onClick={pick(() => go(t))}
                  className={cx(row, active === t.path && 'font-medium !text-brand-700')}>
                  {t.pinned && <Pin size={13} className="shrink-0 text-slate-400" />}{t.dirty && <Dot />}
                  <span className="truncate">{titles.get(t.path)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="my-1 h-px bg-slate-200" />
          <button role="menuitem" type="button" className={row} disabled={!open.some((t) => !t.pinned)}
            onClick={pick(() => onClose(open.filter((t) => !t.pinned).map((t) => t.path)))}>
            <span className="w-[0.9375rem]" /> Cerrar todas
          </button>
        </div>
      )}
    </nav>
  )
}

const tabCls = (active: boolean) => cx(
  'flex h-8 items-center gap-1.5 rounded-t-lg border border-b-0 text-[0.8125rem] whitespace-nowrap transition-colors',
  active ? 'border-slate-200 bg-surface font-medium text-brand-700' : 'border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900',
)

/** Pantallas abiertas en el celular: se elige o se cierra desde una lista. */
export function OpenTabsSheet({ state, open, onDismiss, onClose }: { state: TabsState; open: boolean; onDismiss: () => void; onClose: (paths: string[]) => void }) {
  const titles = tabTitles(state.tabs)
  const list: Tab[] = state.tabs.filter((t) => !t.closing && t.path !== '/')
  const loose = list.filter((t) => !t.pinned).map((t) => t.path)
  return (
    <Modal title="Pantallas abiertas" open={open} onClose={onDismiss} footer={loose.length > 1
      ? <Button variant="secondary" onClick={() => { onDismiss(); onClose(loose) }}>Cerrar todas</Button> : undefined}>
      {list.length === 0 && (
        <p className="py-4 text-center text-sm text-slate-500">
          No hay otras pantallas abiertas. Las que abras quedarán aquí con lo que estabas haciendo. <Link to="/" onClick={onDismiss} className="text-brand-700">Ir a Inicio</Link>
        </p>
      )}
      <ul className="-mx-2">
        {list.map((t) => (
          <li key={t.path} className="flex items-center">
            <button type="button" onClick={() => { onDismiss(); state.go(t) }} aria-current={state.active === t.path ? 'page' : undefined}
              className={cx('flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm active:bg-slate-100', state.active === t.path ? 'font-semibold text-brand-700' : 'text-slate-700')}>
              {t.dirty && <Dot />}<span className="truncate">{titles.get(t.path)}</span>
            </button>
            <button type="button" onClick={() => state.pin(t.path)} aria-pressed={t.pinned} aria-label={`${t.pinned ? 'Soltar' : 'Fijar'} ${titles.get(t.path)}`}
              className={cx('grid size-11 shrink-0 place-items-center rounded-lg', t.pinned ? 'text-brand-600' : 'text-slate-300')}><Pin size={17} /></button>
            <button type="button" onClick={() => { if (t.dirty) onDismiss(); onClose([t.path]) }} aria-label={`Cerrar ${titles.get(t.path)}`}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-400"><X size={18} /></button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
