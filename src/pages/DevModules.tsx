import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, RotateCcw, Save } from 'lucide-react'
import { Button, ErrorBox, Input, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { MENU, type MenuItem } from '../lib/menu'
import { alwaysVisible } from '../lib/menuConfig'
import { useCan, UI } from '../lib/permissions'
import { useTabDirty } from '../lib/tabs'
import { toast } from '../lib/toast'
import { useDraft } from '../lib/useDraft'

interface Modules { dev: Record<string, string>; hidden: string[] }
const EMPTY: Modules = { dev: {}, hidden: [] }
const ITEMS = MENU.flatMap((g) => g.items).filter((i) => i.path !== '/')

/** Desarrollador › Estado de apartados: cuáles funcionan, cuáles están en desarrollo y cuáles se ven en el menú. */
export default function DevModules() {
  const qc = useQueryClient()
  const can = useCan()
  const editable = can([UI.estadoApartados], 'edit')
  const q = useQuery({ queryKey: ['dev-modules'], queryFn: () => api<Modules>('/dev/modules') })
  const [cfg, setCfg] = useDraft<Modules>(q.data, EMPTY)
  const save = useMutation({
    mutationFn: () => api<Modules>('/dev/modules', { method: 'PUT', body: cfg }),
    onSuccess: (d) => {
      setCfg(d)
      qc.setQueryData(['dev-modules'], d)
      qc.invalidateQueries({ queryKey: ['menu-config'] })
      qc.invalidateQueries({ queryKey: ['admin-menu'] })
      toast.success('Estado guardado', 'Los cambios se ven al instante para todos')
    },
  })
  const dirty = JSON.stringify(cfg) !== JSON.stringify(q.data ?? EMPTY)
  useTabDirty(dirty)

  const setDev = (path: string, on: boolean) => setCfg((c) => {
    const dev = { ...c.dev }
    if (on) dev[path] = ''
    else delete dev[path]
    return { ...c, dev: Object.fromEntries(Object.entries(dev).sort(([a], [b]) => (a < b ? -1 : 1))) }
  })
  const setNote = (path: string, note: string) => setCfg((c) => ({ ...c, dev: { ...c.dev, [path]: note } }))
  const toggle = (path: string) => setCfg((c) => ({ ...c, hidden: c.hidden.includes(path) ? c.hidden.filter((p) => p !== path) : [...c.hidden, path].sort() }))

  const inDev = (i: MenuItem) => !i.ready || i.path in cfg.dev
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const dev = ITEMS.filter(inDev).length
  const hidden = ITEMS.filter((i) => cfg.hidden.includes(i.path)).length

  return (
    <>
      <PageHeader title="Estado de apartados" subtitle="Elige qué apartados están en funcionamiento, cuáles en desarrollo y cuáles se ven en el menú"
        actions={<>
          <Button variant="secondary" disabled={!dirty} onClick={() => setCfg(q.data ?? EMPTY)}><RotateCcw size={15} /> Deshacer</Button>
          <Button disabled={!dirty || !editable || save.isPending} onClick={() => save.mutate()}><Save size={15} /> Guardar</Button>
        </>} />
      <ErrorBox error={q.error ?? save.error} />
      <div className="mb-4 rounded-xl border border-slate-200 bg-surface p-4 text-sm text-slate-600 shadow-card">
        <p className="font-medium text-slate-900">
          {count(ITEMS.length - dev, 'apartado en funcionamiento', 'apartados en funcionamiento')} · {dev} en desarrollo · {count(hidden, 'oculto', 'ocultos')}
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><b>En funcionamiento:</b> lo abre quien tenga permiso.</li>
          <li><b>En desarrollo:</b> solo lo abren los administradores y los roles con permiso en «Estado de apartados». A los demás no les sale en el menú y, si entran, ven el aviso que escribas.</li>
          <li><b>Ojo tachado:</b> no sale en el menú de nadie. Es el mismo ajuste de Administración › Menú de inicio.</li>
        </ul>
      </div>
      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
        {MENU.filter((g) => g.label !== 'Inicio').map((g) => (
          <section key={g.label} className="rounded-xl border border-slate-200 bg-surface shadow-card">
            <h2 className="flex items-center gap-2 border-b border-slate-200 px-4 py-2.5 text-sm font-semibold"><g.icon size={16} className="text-slate-500" /> {g.label}</h2>
            <ul className="divide-y divide-slate-100">
              {g.items.map((i) => {
                const off = cfg.hidden.includes(i.path)
                const locked = alwaysVisible(i.path)
                const fixed = i.path.startsWith('/desarrollador')
                return (
                  <li key={i.path} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" disabled={!editable || locked} onClick={() => toggle(i.path)} aria-pressed={!off}
                        aria-label={`${off ? 'Mostrar' : 'Ocultar'} ${i.label} en el menú`} title={locked ? 'Este apartado no se puede ocultar' : off ? 'Mostrar en el menú' : 'Ocultar del menú'}
                        className={`grid size-9 shrink-0 place-items-center rounded-lg border ${off ? 'border-slate-200 text-slate-400' : 'border-brand-200 bg-brand-50 text-brand-700 dark:bg-brand-500/10'} disabled:opacity-50`}>
                        {off ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                      <span className={`min-w-0 flex-1 text-sm max-sm:basis-[calc(100%-3rem)] ${off ? 'text-slate-400' : 'text-slate-800'}`}>{i.label}</span>
                      {!i.ready
                        ? <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500 max-sm:ml-11" title="La pantalla todavía no existe en el sistema">Falta construir</span>
                        : fixed ? <span className="text-xs text-slate-500 max-sm:ml-11">Siempre disponible</span>
                          : <StateSwitch label={i.label} dev={i.path in cfg.dev} disabled={!editable} onChange={(on) => setDev(i.path, on)} />}
                    </div>
                    {i.ready && i.path in cfg.dev && (
                      <Input className="mt-2" value={cfg.dev[i.path]} maxLength={200} disabled={!editable} aria-label={`Aviso de ${i.label}`}
                        placeholder="Aviso para los usuarios (opcional): p. ej. Disponible desde el lunes" onChange={(e) => setNote(i.path, e.target.value)} />
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  )
}

function StateSwitch({ label, dev, disabled, onChange }: { label: string; dev: boolean; disabled: boolean; onChange: (dev: boolean) => void }) {
  const cls = (on: boolean, tone: string) => `rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${on ? tone : 'text-slate-500 hover:bg-slate-100'} disabled:cursor-default`
  return (
    <div role="group" aria-label={`Estado de ${label}`} className="inline-flex rounded-lg border border-slate-200 p-0.5 max-sm:ml-11">
      <button type="button" disabled={disabled} aria-pressed={!dev} onClick={() => dev && onChange(false)} className={cls(!dev, 'bg-brand-600 text-white')}>Funcionando</button>
      <button type="button" disabled={disabled} aria-pressed={dev} onClick={() => !dev && onChange(true)} className={cls(dev, 'bg-amber-100 text-amber-800')}>En desarrollo</button>
    </div>
  )
}
