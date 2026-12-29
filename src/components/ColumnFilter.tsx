import { Filter, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { describe, isActive, specParams, type FilterSpec, type FilterValues } from '../lib/columnFilters'
import { Input, Select } from './ui'

/*
 * Filtros por columna para tablas de listado: un embudo en el encabezado abre el filtro de esa columna
 * (texto «contiene», lista, rango de números o rango de fechas). Los valores son parámetros de la API.
 */

export function FilterEditor({ spec, values, onChange, autoFocus }: {
  spec: FilterSpec
  values: FilterValues
  onChange: (patch: FilterValues) => void
  autoFocus?: boolean
}) {
  const v = (p: string) => values[p] ?? ''
  if (spec.kind === 'text') {
    return (
      <Input autoFocus={autoFocus} value={v(spec.param)} placeholder={spec.placeholder ?? 'Contiene…'}
        inputMode={spec.numeric ? 'numeric' : undefined}
        onChange={(e) => onChange({ [spec.param]: spec.numeric ? e.target.value.replace(/\D/g, '') : e.target.value })} />
    )
  }
  if (spec.kind === 'list') {
    return (
      <Select autoFocus={autoFocus} value={v(spec.param)} onChange={(e) => onChange({ [spec.param]: e.target.value })}>
        <option value="">{spec.all ?? 'Todos'}</option>
        {spec.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    )
  }
  if (spec.kind === 'range') {
    const num = (x: string) => x.replace(spec.integer ? /[^\d]/g : /[^\d.]/g, '')
    return (
      <div className="flex items-center gap-1.5">
        <Input autoFocus={autoFocus} inputMode="decimal" placeholder="Desde" value={v(spec.min)} aria-label="Desde"
          onChange={(e) => onChange({ [spec.min]: num(e.target.value) })} />
        <span className="text-slate-400">–</span>
        <Input inputMode="decimal" placeholder="Hasta" value={v(spec.max)} aria-label="Hasta"
          onChange={(e) => onChange({ [spec.max]: num(e.target.value) })} />
      </div>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <label className="text-xs text-slate-500">Desde
        <Input autoFocus={autoFocus} type="date" value={v(spec.from)} onChange={(e) => onChange({ [spec.from]: e.target.value })} />
      </label>
      <label className="text-xs text-slate-500">Hasta
        <Input type="date" value={v(spec.to)} onChange={(e) => onChange({ [spec.to]: e.target.value })} />
      </label>
    </div>
  )
}

/** Embudo del encabezado: abre un panel flotante (en un portal, para no quedar cortado por el scroll de la tabla). */
export function HeaderFilter({ label, spec, values, onChange }: {
  label: string
  spec: FilterSpec
  values: FilterValues
  onChange: (patch: FilterValues) => void
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const active = isActive(spec, values)
  const width = spec.kind === 'text' || spec.kind === 'list' ? 240 : 280

  useLayoutEffect(() => {
    if (!open || !btn.current) return
    const r = btn.current.getBoundingClientRect()
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)) })
  }, [open, width])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') setOpen(false) }
    const onScroll = (e: Event) => { if (!panel.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open])

  const clear = () => onChange(Object.fromEntries(specParams(spec).map((p) => [p, ''])))

  return (
    <>
      <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-label={`Filtrar ${label}`} aria-expanded={open}
        title={active ? `Filtro: ${describe(spec, values)}` : `Filtrar ${label}`}
        className={`ml-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded align-middle transition ${active
          ? 'bg-brand-600 text-white' : 'text-slate-400 opacity-60 hover:bg-slate-200 hover:text-slate-700 hover:opacity-100'}`}>
        <Filter size={11} strokeWidth={2.5} />
      </button>
      {open && pos && createPortal(
        <div ref={panel} role="dialog" aria-label={`Filtro de ${label}`} style={{ top: pos.top, left: pos.left, width }}
          className="pop-in fixed z-50 rounded-lg border border-slate-200 bg-surface p-3 text-left text-sm font-normal tracking-normal normal-case shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">{label}</span>
            {active && (
              <button type="button" onClick={clear} className="inline-flex items-center gap-0.5 text-xs text-brand-700 hover:underline">
                <X size={12} /> Quitar
              </button>
            )}
          </div>
          <FilterEditor spec={spec} values={values} onChange={onChange} autoFocus />
        </div>,
        document.body,
      )}
    </>
  )
}
