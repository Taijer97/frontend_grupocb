import { Compass, ListChecks, ArrowLeft, ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, Lock, LogOut, Menu as MenuIcon, Moon, PartyPopper, Search, Sun, UserRound, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useNavigate, type Location, type NavigationType } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { actionFor, MENU, screensFor, titleFor, type MenuGroup } from '../lib/menu'
import { pinInfo } from '../lib/pins'
import { applyMenuConfig, useMenuConfig, useModules } from '../lib/menuConfig'
import { InDevelopment } from '../pages/ComingSoon'
import PinButton from './PinButton'
import StoreSwitcher from './StoreSwitcher'
import { useCanOpen } from '../lib/permissions'
import { useRealtime } from '../lib/realtime'
import CommandPalette from './CommandPalette'
import NotificationBell from './NotificationBell'
import Logo, { APP_NAME } from './Logo'
import { ThemeButton } from './ThemeToggle'
import { useTheme } from '../lib/theme'
import MobileNav, { parentPath } from './MobileNav'
import Toaster from './Toaster'
import FetchBar from './FetchBar'
import { GuideRunner } from './FirstSteps'
import { useFirstSteps, useTasks } from '../lib/firstSteps'
import Tour, { TourInvite } from './Tour'
import { useTour } from '../lib/tour'
import TabBar, { OpenTabsSheet, TabPane, useCloseTabs } from './TabBar'
import { MAX_TABS, useTabsState } from '../lib/tabs'
import { toast } from '../lib/toast'
import IdleGuard from './IdleGuard'
import { FestiveLogoBadge, FestiveParticles, FestiveStrip } from './Festive'
import { showOccasionAgain, useOccasion } from '../lib/occasions'

const store = {
  get: (k: string) => localStorage.getItem(`gnsis.${k}`) === '1',
  set: (k: string, v: boolean) => localStorage.setItem(`gnsis.${k}`, v ? '1' : '0'),
}

/** Grupo que contiene la ruta actual (la ruta más específica gana). */
function activeGroup(pathname: string): string | undefined {
  let best: { group: string; len: number } | undefined
  for (const g of MENU) for (const i of g.items) {
    const match = i.path === '/' ? pathname === '/' : pathname === i.path || pathname.startsWith(i.path + '/')
    if (match && (!best || i.path.length > best.len)) best = { group: g.label, len: i.path.length }
  }
  return best?.group
}

/** Marco del sistema. `location` es la última pantalla con pestaña: los reportes para imprimir se ven aparte. */
export default function Layout({ location, nav, routes }: { location: Location; nav: NavigationType; routes: ReactNode }) {
  const { user } = useAuth()
  const tabs = useTabsState(location, nav, user!.id)
  const pathname = tabs.active
  const closing = useCloseTabs(tabs)
  const [sheetOpen, setSheetOpen] = useState(false)
  const openTabs = tabs.tabs.filter((t) => t.path !== '/' && !t.closing)
  const evicted = tabs.evicted
  const told = useRef(evicted) // el aviso sale una sola vez, también al volver de un reporte
  useEffect(() => {
    if (!evicted || told.current === evicted) return
    told.current = evicted
    toast.info(`Se cerró «${titleFor(evicted.path) ?? 'una pestaña'}»`, `Se pueden tener ${MAX_TABS} abiertas; era la que llevaba más tiempo sin usarse.`)
  }, [evicted])
  useRealtime(user?.id)
  const [mobileOpen, setMobileOpen] = useState(false)
  const tour = useTour()
  const [rail, setRail] = useState(() => store.get('sidebarRail'))
  const [showSoon, setShowSoon] = useState(() => store.get('showSoon'))
  const [paletteOpen, setPaletteOpen] = useState(false)
  const current = activeGroup(pathname)
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const [lastGroup, setLastGroup] = useState(current)
  if (current !== lastGroup) {
    setLastGroup(current)
    setToggled({})
  }

  useEffect(() => {
    const t = titleFor(pathname)
    document.title = t ? `${t} · ${APP_NAME}` : APP_NAME
  }, [pathname])

  // Una pantalla nueva empieza arriba; al volver a una pestaña, donde estaba (se desplaza <main>, no la ventana)
  const mainRef = useRef<HTMLElement>(null)
  const scrolls = useRef(new Map<number, number>())
  const paneId = tabs.tabs.find((t) => t.path === pathname)?.id ?? 0
  useLayoutEffect(() => { mainRef.current?.scrollTo({ top: scrolls.current.get(paneId) ?? 0 }) }, [paneId])
  useEffect(() => { setMobileOpen(false) }, [pathname])

  // Al cambiar de pantalla, el contenido entra con un fundido y un leve desplazamiento hacia arriba.
  // Se anima sin volver a montar la página (no se pierde lo escrito) y sin dejar transform aplicado
  // al terminar (un transform fijo rompería las ventanas emergentes de la página).
  const pageRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = pageRef.current
    if (!el || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const a = el.animate(
      [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
      { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
    return () => a.cancel()
  }, [pathname])

  // Menú del celular: se cierra con Escape o deslizando hacia la izquierda
  const touch = useRef<{ x: number; y: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current
    touch.current = null
    if (!t) return
    const dx = e.changedTouches[0].clientX - t.x
    if (dx < -60 && Math.abs(e.changedTouches[0].clientY - t.y) < Math.abs(dx)) setMobileOpen(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const can = useCanOpen()
  const menuCfg = useMenuConfig()
  const { noteFor, blocked } = useModules()
  const groups = applyMenuConfig(MENU, menuCfg).map((g) => ({ ...g, items: g.items.filter((i) => (showSoon || (i.ready && !blocked(i.path))) && can(i.ui, i.action)) }))
    .filter((g) => g.items.length > 0)
  const isOpen = (g: MenuGroup) => toggled[g.label] ?? g.label === current
  const narrow = rail && !mobileOpen
  const [flyout, setFlyout] = useState<{ label: string; anchor: HTMLElement; keyboard: boolean } | null>(null) // menú contraído: grupo desplegado al costado
  const closeFlyout = useCallback(() => setFlyout(null), [])
  useEffect(closeFlyout, [pathname, narrow, closeFlyout])
  const crumbGroup = current && current !== 'Inicio' ? current : undefined
  const crumbPage = titleFor(pathname)
  const navigate = useNavigate()
  const back = parentPath(pathname)
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(back ?? '/'))

  return (
    <div className="flex h-dvh bg-canvas">
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setMobileOpen(false)} />}

      {/* Menú lateral */}
      <aside
        className={`${mobileOpen ? 'flex' : 'hidden'} fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-slate-200 bg-surface md:static md:flex ${narrow ? 'md:w-[4.25rem]' : 'md:w-64'} transition-[width] duration-200`}
        onClick={(e) => (e.target as HTMLElement).closest('a') && setMobileOpen(false)}
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      >
        <div className={`flex h-16 shrink-0 items-center ${narrow ? 'justify-center' : 'justify-between px-4'}`}>
          <Link to="/" aria-label="Inicio" className="relative"><FestiveLogoBadge /><Logo compact={narrow} /></Link>
          <button className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 md:hidden" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú">
            <X size={18} />
          </button>
        </div>

        <nav data-tour="menu" className={`min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-3 ${narrow ? 'px-2.5' : 'px-3'}`}>
          {!narrow && <p className="px-2 pt-2 pb-1.5 text-[0.6875rem] font-semibold tracking-wider text-slate-400 uppercase">Módulos</p>}
          {groups.map((group) => {
            const Icon = group.icon
            const active = group.label === current
            if (group.items.length === 1 && group.items[0].path === '/') {
              return (
                <NavLink key={group.label} to="/" end title={group.label} className={({ isActive }) => topCls(isActive, narrow)}>
                  <Icon size={18} className="shrink-0" /> {!narrow && 'Inicio'}
                </NavLink>
              )
            }
            const items = group.items.map((item) => (
              <div key={item.path} className="group/item relative">
                <NavLink to={item.path} end onClick={closeFlyout} className={({ isActive }) => `${subCls(isActive)} pr-7 max-md:py-2.5 max-md:pr-10`}>
                  <span className="flex-1 truncate">{item.label}</span>
                  {!item.ready && <span className="rounded bg-slate-100 px-1.5 py-px text-[0.625rem] font-medium text-slate-500">Pronto</span>}
                  {item.ready && noteFor(item.path) !== undefined && <span className="shrink-0 rounded bg-amber-50 px-1.5 py-px text-[0.625rem] font-medium text-amber-700">En desarrollo</span>}
                </NavLink>
                {item.ready && <PinButton path={item.path} className="absolute top-1/2 right-1 -translate-y-1/2 max-md:right-0" />}
              </div>
            ))
            if (narrow) {
              const shown = flyout?.label === group.label
              return (
                <div key={group.label}>
                  <button type="button" title={shown ? undefined : group.label} aria-label={group.label} aria-expanded={shown}
                    className={`${topCls(active, true)} ${shown && !active ? 'bg-slate-100 !text-slate-900' : ''}`}
                    onClick={(e) => setFlyout(shown ? null : { label: group.label, anchor: e.currentTarget, keyboard: e.detail === 0 })}>
                    <Icon size={18} className="shrink-0" />
                  </button>
                  {shown && <Flyout title={group.label} anchor={flyout.anchor} focus={flyout.keyboard} onClose={closeFlyout}>{items}</Flyout>}
                </div>
              )
            }
            const open = isOpen(group)
            return (
              <div key={group.label}>
                <button className={`${topCls(false)} ${active ? '!text-slate-900' : ''}`}
                  onClick={() => setToggled((t) => ({ ...t, [group.label]: !open }))} aria-expanded={open}>
                  <Icon size={18} className={`shrink-0 ${active ? 'text-brand-600' : ''}`} /> {group.label}
                  <ChevronDown size={15} className={`ml-auto text-slate-400 transition-transform ${open ? '' : '-rotate-90'}`} />
                </button>
                {open && (
                  <div className="mt-0.5 mb-1 ml-[1.0625rem] space-y-0.5 border-l border-slate-200 pl-3">
                    {items}
                  </div>
                )}
              </div>
            )
          })}
        </nav>

        <div className={`space-y-1 border-t border-slate-200 ${narrow ? 'p-2.5' : 'p-3'}`}>
          {!narrow && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-50">
              <input type="checkbox" className="accent-brand-600" checked={showSoon}
                onChange={(e) => { setShowSoon(e.target.checked); store.set('showSoon', e.target.checked) }} />
              Mostrar módulos en construcción
            </label>
          )}
          <button className={`hidden w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-50 hover:text-slate-800 md:flex ${narrow ? 'justify-center' : ''}`}
            onClick={() => { setRail(!rail); store.set('sidebarRail', !rail) }} title={rail ? 'Expandir menú' : 'Contraer menú'}>
            {rail ? <ChevronsRight size={16} /> : <><ChevronsLeft size={16} /> Contraer menú</>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior */}
        <header className="relative flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 bg-surface px-4 md:px-6">
          <FetchBar />
          {back ? (
            <button className="-ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden" onClick={goBack} aria-label="Atrás">
              <ArrowLeft size={20} />
            </button>
          ) : (
            <button className="-ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden" onClick={() => setMobileOpen(true)} aria-label="Menú">
              <MenuIcon size={20} />
            </button>
          )}
          <nav aria-label="Ruta" className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
            {crumbGroup && <><span className="hidden whitespace-nowrap text-slate-500 lg:inline">{crumbGroup}</span><ChevronRight size={14} className="hidden shrink-0 text-slate-300 lg:block" /></>}
            <span className="truncate font-medium text-slate-900">{crumbPage ?? APP_NAME}</span>
            {noteFor(pathname) !== undefined && <span className="shrink-0 rounded bg-amber-50 px-1.5 py-px text-[0.6875rem] font-medium text-amber-700">En desarrollo</span>}
            {pathname !== '/' && pinInfo(pathname) && <PinButton path={pathname} always />}
          </nav>

          <div className="ml-auto flex min-w-0 items-center gap-1.5">
            <StoreSwitcher />
            <button data-tour="search" onClick={() => setPaletteOpen(true)}
              className="hidden h-9 w-64 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-left text-sm text-slate-400 transition hover:border-slate-300 lg:flex">
              <Search size={15} /> <span className="flex-1">Buscar…</span>
              <kbd className="rounded border border-slate-200 bg-surface px-1.5 font-sans text-[0.625rem] font-medium text-slate-500">Ctrl K</kbd>
            </button>
            <button data-tour="search" onClick={() => setPaletteOpen(true)} className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Buscar">
              <Search size={18} />
            </button>
            <ThemeButton className="hidden sm:grid" />
            <NotificationBell />
            <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
            <UserMenu onTour={() => { setMobileOpen(false); tour.start() }} />
          </div>
          <FestiveStrip />
        </header>

        <TabBar state={tabs} onClose={closing.request} />

        <main ref={mainRef} onScroll={(e) => { if (e.target === e.currentTarget) scrolls.current.set(paneId, e.currentTarget.scrollTop) }} className="min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 md:p-6 lg:p-8">
          <div ref={pageRef} className="mx-auto max-w-[87.5rem]">
            {tabs.tabs.filter((t) => t.mounted).sort((a, b) => a.id - b.id).map((t) => (
              <TabPane key={t.id} path={t.path} search={t.search} active={t.path === pathname}
                // con datos sin guardar no se le cierra la pantalla: el aviso sale cuando guarde
                allowed={can(screensFor(t.path), actionFor(t.path)) && (!blocked(t.path) || !!t.dirty)}
                routes={routes} denied={blocked(t.path) && can(screensFor(t.path), actionFor(t.path)) ? <InDevelopment path={t.path} note={noteFor(t.path)} /> : NO_ACCESS} report={tabs.report} recheck={tabs.recheck} leave={tabs.leave} />
            ))}
          </div>
        </main>
        <MobileNav onTabs={() => { setMobileOpen(false); setSheetOpen(true) }} tabCount={openTabs.length} unsaved={openTabs.some((t) => t.dirty)} onMenu={() => setMobileOpen((o) => !o)} menuOpen={mobileOpen} />
      </div>

      {paletteOpen && <CommandPalette open onClose={() => setPaletteOpen(false)} />}
      <OpenTabsSheet state={tabs} open={sheetOpen} onDismiss={() => setSheetOpen(false)} onClose={closing.request} />
      {closing.dialog}
      <Toaster />
      <IdleGuard />
      <FestiveParticles />
      <GuideRunner pathname={pathname} />
      {tour.running ? <Tour onClose={tour.finish} /> : tour.invite && pathname === '/' && !mobileOpen && <TourInvite onStart={tour.start} onDismiss={tour.finish} />}
    </div>
  )
}

/** Opciones de un grupo al costado del menú contraído. En un portal: el menú se desplaza y las recortaría. */
function Flyout({ title, anchor, focus, onClose, children }: { title: string; anchor: HTMLElement; focus: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const at = anchor.getBoundingClientRect()
    el.style.left = `${at.right + 12}px`
    el.style.top = `${Math.max(8, Math.min(at.top - 6, window.innerHeight - el.offsetHeight - 8))}px` // sin salirse por abajo
    if (focus) el.querySelector('a')?.focus() // abierto con el teclado
  }, [anchor, focus])
  useEffect(() => {
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { onClose(); anchor.focus() } }
    window.addEventListener('mousedown', outside)
    window.addEventListener('focusin', outside)
    window.addEventListener('wheel', outside, { passive: true })
    window.addEventListener('resize', onClose)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', outside)
      window.removeEventListener('focusin', outside)
      window.removeEventListener('wheel', outside)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('keydown', onKey)
    }
  }, [anchor, onClose])
  return createPortal(
    <div ref={ref} role="group" aria-label={title}
      className="pop-in fixed z-50 max-h-[calc(100dvh-1rem)] w-60 space-y-0.5 overflow-y-auto rounded-xl border border-slate-200 bg-surface p-1.5 shadow-lg">
      <p className="px-2 pt-1 pb-1 text-xs font-semibold text-slate-900">{title}</p>
      {children}
    </div>,
    document.body,
  )
}

function NoAccess() {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-xl border border-slate-200 bg-surface p-8 text-center shadow-card">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500"><Lock size={22} /></span>
      <h1 className="mt-4 text-lg font-semibold text-slate-900">No tienes acceso a esta pantalla</h1>
      <p className="mt-1 text-sm text-slate-500">Tu rol no tiene permiso para verla. Si la necesitas, pide a un administrador que te dé el permiso.</p>
      <Link to="/" className="mt-5 inline-block text-sm font-medium text-brand-700 hover:underline">Volver al inicio</Link>
    </div>
  )
}

const NO_ACCESS = <NoAccess />

function UserMenu({ onTour }: { onTour: () => void }) {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey) }
  }, [open])

  const festiveHidden = useOccasion().hidden
  const steps = useFirstSteps()
  const tasks = useTasks()
  const { dark, setPref } = useTheme()
  const initials = (user?.fullname ?? '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  return (
    <div ref={ref} className="relative">
      <button data-tour="user" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className="flex items-center gap-2 rounded-lg py-1 pr-2 pl-1 hover:bg-slate-100">
        <span className="grid size-8 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{initials}</span>
        <span className="hidden max-w-40 truncate text-sm font-medium text-slate-700 lg:block">{user?.fullname}</span>
        <ChevronDown size={14} className="hidden text-slate-400 sm:block" />
      </button>
      {open && (
        <div role="menu" className="pop-in absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-surface p-1.5 shadow-lg">
          <div className="px-2.5 py-2">
            <div className="truncate text-sm font-medium text-slate-900">{user?.fullname}</div>
            {user?.email && <div className="truncate text-xs text-slate-500">{user.email}</div>}
            <div className="mt-1 truncate text-xs text-slate-500">
              {user?.permissions?.roles.length ? user.permissions.roles.join(' · ') : 'Sin rol asignado'}
            </div>
          </div>
          <div className="my-1 h-px bg-slate-200" />
          <Link role="menuitem" to="/perfil" onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100">
            <UserRound size={16} className="text-slate-500" /> Mi perfil
          </Link>
          <button role="menuitem" onClick={() => { setOpen(false); onTour() }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100">
            <Compass size={16} className="text-slate-500" /> Ver el recorrido
          </button>
          {steps.state?.hidden && tasks.length > 0 && (
            <Link role="menuitem" to="/" onClick={() => { setOpen(false); steps.setHidden(false) }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100">
              <ListChecks size={16} className="text-slate-500" /> Mostrar primeros pasos
            </Link>
          )}
          <button role="menuitem" onClick={() => setPref(dark ? 'light' : 'dark')}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 sm:hidden">
            {dark ? <Sun size={16} className="text-slate-500" /> : <Moon size={16} className="text-slate-500" />} {dark ? 'Tema claro' : 'Tema oscuro'}
          </button>
          {festiveHidden && (
            <button role="menuitem" onClick={() => { showOccasionAgain(); setOpen(false) }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100">
              <PartyPopper size={16} className="text-slate-500" /> Mostrar adornos de {festiveHidden.name}
            </button>
          )}
          <button role="menuitem" onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100">
            <LogOut size={16} className="text-slate-500" /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  )
}

function topCls(active: boolean, narrow = false) {
  return [
    'flex w-full items-center gap-2.5 rounded-lg text-sm font-medium transition-colors',
    narrow ? 'justify-center py-2.5' : 'px-2 py-2',
    active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
  ].join(' ')
}

function subCls(active: boolean) {
  return [
    'flex items-center gap-2 rounded-md px-2 py-1.5 text-[0.8125rem] transition-colors',
    active ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900',
  ].join(' ')
}
