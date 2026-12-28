import { Home, Layers, Menu as MenuIcon } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { pinInfo, usePins } from '../lib/pins'
import { MENU } from '../lib/menu'
import { useCanGo } from '../lib/menuConfig'

/** Atajos por defecto si el usuario aún no ancló nada (se muestran los que su rol puede ver). */
const DEFAULTS = ['/creditos', '/cobranzas/procesar-pagos', '/creditos/ventas', '/stock/tiendas', '/catalogo/productos']

/** Barra inferior en el celular: Inicio, dos anclados (o atajos), pantallas abiertas y Menú (Buscar está arriba). */
export default function MobileNav({ onTabs, tabCount, unsaved, onMenu, menuOpen }: { onTabs: () => void; tabCount: number; unsaved: boolean; onMenu: () => void; menuOpen: boolean }) {
  const can = useCanGo()
  const { pins } = usePins()
  const shortcuts = [...pins, ...DEFAULTS]
    .filter((p, i, all) => all.indexOf(p) === i && p !== '/' && pinInfo(p) && can(p))
    .slice(0, 2)

  const item = 'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[0.65625rem] font-medium'
  const idle = 'text-slate-500 active:bg-slate-100'
  return (
    <nav aria-label="Navegación rápida"
      className="relative z-20 flex shrink-0 border-t border-slate-200 bg-surface/95 px-1.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden print:hidden">
      <NavLink to="/" end className={({ isActive }) => `${item} ${isActive ? 'text-brand-700' : idle}`}>
        <Home size={20} /> Inicio
      </NavLink>
      {shortcuts.map((p) => {
        const info = pinInfo(p)!
        const Icon = info.icon
        return (
          <NavLink key={p} to={p} end className={({ isActive }) => `${item} ${isActive ? 'text-brand-700' : idle}`}>
            <Icon size={20} /> <span className="max-w-full truncate px-1">{info.label}</span>
          </NavLink>
        )
      })}
      <button type="button" data-tour="tabs" onClick={onTabs} aria-label={`Pantallas abiertas: ${tabCount}${unsaved ? ', con datos sin guardar' : ''}`} className={`${item} ${idle}`}>
        <span className="relative">
          <Layers size={20} />
          {tabCount > 0 && <span className={`absolute -top-1.5 left-3 min-w-4 rounded-full px-1 text-center text-[0.625rem] leading-4 font-semibold ${unsaved ? 'bg-amber-400 text-slate-900' : 'bg-brand-600 text-white'}`}>{tabCount}</span>}
        </span> Abiertas
      </button>
      <button type="button" data-tour="menu" onClick={onMenu} aria-expanded={menuOpen} className={`${item} ${menuOpen ? 'text-brand-700' : idle}`}>
        <MenuIcon size={20} /> Menú
      </button>
    </nav>
  )
}

/** Ruta «padre» para el botón Atrás de las pantallas internas (p. ej. /creditos/contrato → /creditos). */
export function parentPath(pathname: string): string | undefined {
  if (pathname === '/') return undefined
  const isMenuItem = MENU.some((g) => g.items.some((i) => i.path === pathname))
  if (isMenuItem) return undefined
  const parts = pathname.split('/').filter(Boolean)
  while (parts.length > 1) {
    parts.pop()
    const p = '/' + parts.join('/')
    if (MENU.some((g) => g.items.some((i) => i.path === p))) return p
  }
  return '/'
}
