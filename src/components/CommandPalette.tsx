import { CornerDownLeft, Search, X, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MENU, QUICK_ACTIONS } from '../lib/menu'
import { applyMenuConfig, useMenuConfig } from '../lib/menuConfig'
import { useCan } from '../lib/permissions'

interface Entry { label: string; path: string; group: string; action?: boolean }

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Buscador rápido de pantallas y acciones (Ctrl+K). */
export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)

  const can = useCan()
  const menuCfg = useMenuConfig()
  const all = useMemo<Entry[]>(() => [
    ...QUICK_ACTIONS.filter((a) => can(a.ui, a.action)).map((a) => ({ label: a.label, path: a.path, group: 'Acciones', action: true })),
    ...applyMenuConfig(MENU, menuCfg).flatMap((g) => g.items.filter((i) => i.ready && can(i.ui)).map((i) => ({ label: i.label, path: i.path, group: g.label }))),
  ], [can, menuCfg])
  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    return all.filter((e) => words.every((w) => norm(`${e.label} ${e.group}`).includes(w))).slice(0, 12)
  }, [all, q])

  if (!open) return null
  const go = (e: Entry | undefined) => { if (e) { navigate(e.path); onClose() } }

  return (
    <div className="fixed inset-0 z-[55] flex items-start justify-center bg-black/50 backdrop-blur-[2px] p-4 pt-[12vh] max-sm:p-3 max-sm:pt-4" onMouseDown={onClose}>
      <div className="w-full max-w-lg overflow-hidden pop-in rounded-2xl border border-slate-200 bg-surface shadow-2xl" onMouseDown={(e) => e.stopPropagation()}
        role="dialog" aria-label="Buscador rápido">
        <div className="flex items-center gap-2 border-b border-slate-200 px-3">
          <Search size={16} className="text-slate-400" />
          <input autoFocus value={q} placeholder="¿A dónde quieres ir? (p. ej. contrato, stock, boleta)"
            className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none"
            onChange={(e) => { setQ(e.target.value); setSel(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
              else if (e.key === 'Enter') { e.preventDefault(); go(results[sel]) }
              else if (e.key === 'Escape') onClose()
            }} />
          <kbd className="rounded border border-slate-200 px-1.5 text-[10px] text-slate-400 max-sm:hidden">Esc</kbd>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="-mr-1 grid size-9 shrink-0 place-items-center text-slate-400 sm:hidden"><X size={18} /></button>
        </div>
        <ul className="max-h-80 overflow-y-auto py-1 max-sm:max-h-[50dvh]">
          {results.map((e, i) => (
            <li key={e.group + e.path}>
              <button type="button" onMouseEnter={() => setSel(i)} onClick={() => go(e)}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm max-sm:py-3 ${i === sel ? 'bg-brand-50 text-brand-700' : 'text-slate-700'}`}>
                {e.action ? <Zap size={14} className="text-amber-500" /> : <span className="w-3.5" />}
                <span className="flex-1">{e.label}</span>
                <span className="text-xs text-slate-400">{e.group}</span>
                {i === sel && <CornerDownLeft size={13} className="text-slate-400" />}
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500">Sin resultados</li>}
        </ul>
      </div>
    </div>
  )
}
