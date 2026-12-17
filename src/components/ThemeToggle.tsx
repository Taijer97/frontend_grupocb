import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type ThemePref } from '../lib/theme'

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Oscuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
]

/** Control segmentado Claro / Oscuro / Sistema. */
export function ThemeSegmented() {
  const { pref, setPref } = useTheme()
  return (
    <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-0.5 rounded-lg bg-slate-100 p-0.5">
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button key={value} type="button" role="radio" aria-checked={pref === value} onClick={() => setPref(value)}
          className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition ${
            pref === value ? 'bg-surface text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}>
          <Icon size={13} /> {label}
        </button>
      ))}
    </div>
  )
}

/** Botón de ícono que alterna entre claro y oscuro. */
export function ThemeButton({ className = '' }: { className?: string }) {
  const { dark, setPref } = useTheme()
  return (
    <button type="button" onClick={() => setPref(dark ? 'light' : 'dark')}
      className={`grid size-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 ${className}`}
      title={dark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'} aria-label={dark ? 'Tema claro' : 'Tema oscuro'}>
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}
