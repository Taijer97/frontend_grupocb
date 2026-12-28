import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Plus, RotateCcw, Save, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, ErrorBox, Input, PageHeader, Select } from '../components/ui'
import { useTabDirty } from '../lib/tabs'
import { useDraft } from '../lib/useDraft'
import { api } from '../lib/api'
import { previewOccasion, THEMES, type Occasion, type OccasionMode, type OccasionsConfig, type OccasionsOut } from '../lib/occasions'
import { useCan, UI } from '../lib/permissions'
import { toast } from '../lib/toast'

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']
const MODES: { value: OccasionMode; label: string; hint: string }[] = [
  { value: 'auto', label: 'En sus días', hint: 'Se ve solo en las fechas indicadas' },
  { value: 'on', label: 'Ahora', hint: 'Se ve desde ya, sin esperar la fecha' },
  { value: 'off', label: 'Apagada', hint: 'No se muestra' },
]
const fmt = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`

/** Administración › Fechas especiales: adornos del sistema (Navidad, Año Nuevo, Fiestas Patrias…). */
export default function AdminOccasions() {
  const qc = useQueryClient()
  const nav = useNavigate()
  const editable = useCan()([UI.menuInicio], 'edit')
  const q = useQuery({ queryKey: ['admin-occasions'], queryFn: () => api<OccasionsOut>('/admin/occasions') })
  const saved = useMemo<OccasionsConfig | undefined>(() => (q.data ? { enabled: q.data.enabled, items: q.data.items } : undefined), [q.data])
  const [cfg, setCfg] = useDraft<OccasionsConfig | null>(saved, null)
  const dirty = !!cfg && JSON.stringify(cfg) !== JSON.stringify(saved)
  useTabDirty(dirty)
  const save = useMutation({
    mutationFn: () => api<OccasionsOut>('/admin/occasions', { method: 'PUT', body: cfg }),
    onSuccess: (d) => {
      setCfg({ enabled: d.enabled, items: d.items })
      qc.setQueryData(['admin-occasions'], d); qc.invalidateQueries({ queryKey: ['occasions'] })
      toast.success('Fechas especiales guardadas', d.active ? `Hoy se ve: ${d.active.name}` : 'Hoy no hay adornos')
    },
  })
  if (!cfg) return <><PageHeader title="Fechas especiales" /><ErrorBox error={q.error} /></>
  const set = (i: number, patch: Partial<Occasion>) => setCfg({ ...cfg, items: cfg.items.map((o, j) => (j === i ? { ...o, ...patch } : o)) })
  const add = () => setCfg({ ...cfg, items: [...cfg.items, { key: `propia_${Date.now()}`, name: 'Aniversario', theme: 'fiesta', start: '01-01', end: '01-01', mode: 'auto', message: '', custom: true }] })
  const preview = (o: Occasion) => {
    const year = new Date().getFullYear()
    previewOccasion({ key: o.key, name: o.name, theme: o.theme, message: o.message, start: `${year}-01-01`, end: `${year}-12-31` })
    nav('/')
  }
  const active = q.data?.active

  return (
    <>
      <PageHeader title="Fechas especiales"
        subtitle="Pequeños adornos en el sistema por Navidad, Año Nuevo, Fiestas Patrias y otras fechas: un detalle en el logo, una guirnalda, un saludo en el Inicio y unos segundos de nieve o confeti. Cada usuario puede ocultarlos."
        actions={<>
          <Button variant="secondary" disabled={!dirty} onClick={() => saved && setCfg(saved)}><RotateCcw size={15} /> Deshacer</Button>
          <Button disabled={!dirty || !editable || save.isPending} onClick={() => save.mutate()}><Save size={15} /> Guardar</Button>
        </>} />
      <ErrorBox error={q.error ?? save.error} />

      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-surface px-4 py-3 shadow-card">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="size-4 accent-brand-600" checked={cfg.enabled} disabled={!editable}
            onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} />
          Mostrar adornos por fechas especiales
        </label>
        <span className="text-sm text-slate-500">
          {active ? <>Hoy se ve: <b className="text-slate-800">{THEMES.find((t) => t.value === active.theme)?.emoji} {active.name}</b> (del {fmt(active.start)} al {fmt(active.end)})</> : 'Hoy no hay ninguna fecha especial.'}
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm sm:min-w-[73.75rem]">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase">
            <tr><th className="px-3 py-2.5">Fecha</th><th className="px-3 py-2.5">Adorno</th><th className="px-3 py-2.5">Días</th><th className="px-3 py-2.5">Cuándo</th><th className="px-3 py-2.5">Mensaje en el Inicio</th><th className="w-24 px-3 py-2.5" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {cfg.items.map((o, i) => {
              const movable = !o.custom && (o.key === 'dia_madre' || o.key === 'dia_padre') && !o.start
              const dates = q.data?.dates[o.key]
              return (
                <tr key={o.key} className={o.mode === 'off' || !cfg.enabled ? 'opacity-60' : ''}>
                  <td className="px-3 py-2"><Input value={o.name} maxLength={40} disabled={!editable} aria-label="Nombre" className="w-44 font-medium sm:!h-8" onChange={(e) => set(i, { name: e.target.value })} /></td>
                  <td className="rt-wide px-3 py-2">
                    <Select value={o.theme} disabled={!editable} aria-label="Adorno" title={THEMES.find((t) => t.value === o.theme)?.hint} className="sm:!h-8 sm:w-44" onChange={(e) => set(i, { theme: e.target.value as Occasion['theme'] })}>
                      {THEMES.map((t) => <option key={t.value} value={t.value}>{t.emoji} {t.label}</option>)}
                    </Select>
                  </td>
                  <td className="rt-wide px-3 py-2 whitespace-nowrap">
                    {movable ? (
                      <span className="text-slate-600" title="Se calcula cada año">
                        {o.key === 'dia_madre' ? '2.º domingo de mayo' : '3.er domingo de junio'}
                        {dates && <span className="block text-xs text-slate-400">este año: {fmt(dates[0])} – {fmt(dates[1])}</span>}
                      </span>
                    ) : (
                      <span className="flex flex-wrap items-center gap-1">
                        <DayPicker value={o.start ?? '01-01'} disabled={!editable} onChange={(v) => set(i, { start: v })} />
                        <span className="text-slate-400">al</span>
                        <DayPicker value={o.end ?? o.start ?? '01-01'} disabled={!editable} onChange={(v) => set(i, { end: v })} />
                      </span>
                    )}
                  </td>
                  <td className="rt-wide px-3 py-2">
                    <div className="inline-flex rounded-lg border border-slate-200 p-0.5 max-sm:flex">
                      {MODES.map((m) => (
                        <button key={m.value} type="button" title={m.hint} disabled={!editable} onClick={() => set(i, { mode: m.value })}
                          className={`rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap max-sm:flex-1 max-sm:py-2 max-sm:text-sm ${o.mode === m.value ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{m.label}</button>
                      ))}
                    </div>
                  </td>
                  <td className="rt-wide px-3 py-2"><Input value={o.message} maxLength={120} disabled={!editable} placeholder="Opcional" aria-label="Mensaje" className="sm:!h-8 sm:min-w-64" onChange={(e) => set(i, { message: e.target.value })} /></td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <button type="button" onClick={() => preview(o)} title="Ver cómo queda (solo tú, hasta que salgas de la vista previa)"
                        className="grid size-8 max-sm:size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand-700"><Eye size={16} /></button>
                      {o.custom && editable && (
                        <button type="button" onClick={() => setCfg({ ...cfg, items: cfg.items.filter((_, j) => j !== i) })} title="Quitar esta fecha"
                          className="grid size-8 max-sm:size-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {editable && <Button variant="secondary" className="mt-3" onClick={add}><Plus size={15} /> Agregar fecha <span className="max-sm:hidden">(aniversario, campaña…)</span></Button>}
      <p className="mt-3 text-xs text-slate-500">Si dos fechas coinciden (por ejemplo, Navidad y Año Nuevo), se muestra la de menos días. Las fechas de fábrica no se borran: se pueden apagar.</p>
    </>
  )
}

function DayPicker({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [m, d] = value.split('-').map(Number)
  const days = new Date(2024, m, 0).getDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    <span className="inline-flex gap-1">
      <Select value={d} disabled={disabled} aria-label="Día" className="!w-[3.6rem] !px-1.5 max-sm:!w-[3.7rem] sm:!h-8" onChange={(e) => onChange(`${pad(m)}-${pad(Number(e.target.value))}`)}>
        {Array.from({ length: days }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </Select>
      <Select value={m} disabled={disabled} aria-label="Mes" className="!w-[4.2rem] !px-1.5 max-sm:!w-[4.4rem] sm:!h-8" onChange={(e) => { const nm = Number(e.target.value); onChange(`${pad(nm)}-${pad(Math.min(d, new Date(2024, nm, 0).getDate()))}`) }}>
        {MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
      </Select>
    </span>
  )
}
