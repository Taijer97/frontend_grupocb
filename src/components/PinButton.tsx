import { Pin } from 'lucide-react'
import { MAX_PINS, usePins } from '../lib/pins'

/** Anclar o desanclar un apartado (sale en Inicio). En el menú aparece al pasar el mouse, o siempre si ya está anclado. */
export default function PinButton({ path, always = false, className = '' }: { path: string; always?: boolean; className?: string }) {
  const { isPinned, toggle, full } = usePins()
  const on = isPinned(path)
  const label = on ? 'Quitar de Inicio' : full ? `Máximo ${MAX_PINS} anclados` : 'Anclar en Inicio'
  return (
    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(path) }}
      disabled={!on && full} title={label} aria-label={label} aria-pressed={on}
      className={`grid size-6 shrink-0 max-md:size-9 place-items-center rounded-md transition disabled:opacity-40 ${on
        ? 'text-brand-600 hover:bg-brand-50'
        : `text-slate-400 hover:bg-slate-100 hover:text-slate-700 ${always ? '' : 'opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 max-md:opacity-100 [@media(hover:none)]:opacity-100'}`} ${className}`}>
      <Pin size={13} className={on ? 'fill-current' : ''} />
    </button>
  )
}
