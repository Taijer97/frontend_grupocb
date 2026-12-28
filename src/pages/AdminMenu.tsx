import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, RotateCcw, Save } from 'lucide-react'
import { Button, ErrorBox, Input, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { MENU } from '../lib/menu'
import { alwaysVisible, EMPTY_MENU_CONFIG, type MenuConfig } from '../lib/menuConfig'
import { useCan, UI } from '../lib/permissions'
import { useTabDirty } from '../lib/tabs'
import { toast } from '../lib/toast'
import { useDraft } from '../lib/useDraft'

/** Administración › Menú de inicio: ocultar o renombrar opciones del menú lateral para todos los usuarios. */
export default function AdminMenu() {
  const qc = useQueryClient()
  const can = useCan()
  const editable = can([UI.menuInicio], 'edit')
  const q = useQuery({ queryKey: ['admin-menu'], queryFn: () => api<MenuConfig>('/admin/menu') })
  const [cfg, setCfg] = useDraft<MenuConfig>(q.data, EMPTY_MENU_CONFIG)
  const save = useMutation({
    mutationFn: () => api<MenuConfig>('/admin/menu', { method: 'PUT', body: cfg }),
    onSuccess: (d) => { setCfg(d); qc.setQueryData(['admin-menu'], d); qc.invalidateQueries({ queryKey: ['menu-config'] }); toast.success('Menú guardado', 'Los cambios se ven al instante para todos') },
  })
  const dirty = JSON.stringify(cfg) !== JSON.stringify(q.data ?? EMPTY_MENU_CONFIG)
  useTabDirty(dirty)
  const toggle = (path: string) => setCfg((c) => ({ ...c, hidden: c.hidden.includes(path) ? c.hidden.filter((p) => p !== path) : [...c.hidden, path] }))
  const rename = (path: string, v: string) => setCfg((c) => {
    const labels = { ...c.labels }
    if (v.trim()) labels[path] = v
    else delete labels[path]
    return { ...c, labels }
  })

  return (
    <>
      <PageHeader title="Menú de inicio" subtitle="Oculta o cambia el nombre de las opciones del menú lateral. Aplica a todos los usuarios; los permisos siguen igual."
        actions={<>
          <Button variant="secondary" disabled={!dirty} onClick={() => setCfg(q.data ?? EMPTY_MENU_CONFIG)}><RotateCcw size={15} /> Deshacer</Button>
          <Button disabled={!dirty || !editable || save.isPending} onClick={() => save.mutate()}><Save size={15} /> Guardar</Button>
        </>} />
      <ErrorBox error={q.error ?? save.error} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {MENU.filter((g) => g.label !== 'Inicio' && g.label !== 'Desarrollador').map((g) => (
          <section key={g.label} className="rounded-xl border border-slate-200 bg-surface shadow-card">
            <h2 className="flex items-center gap-2 border-b border-slate-200 px-4 py-2.5 text-sm font-semibold"><g.icon size={16} className="text-slate-500" /> {g.label}</h2>
            <ul className="divide-y divide-slate-100">
              {g.items.map((i) => {
                const hidden = cfg.hidden.includes(i.path)
                const locked = alwaysVisible(i.path)
                return (
                  <li key={i.path} className={`flex items-center gap-2 px-4 py-2 ${hidden ? 'opacity-60' : ''}`}>
                    <button type="button" disabled={!editable || locked} onClick={() => toggle(i.path)}
                      title={locked ? 'Esta opción no se puede ocultar' : hidden ? 'Mostrar' : 'Ocultar'}
                      className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${hidden ? 'border-slate-200 text-slate-400' : 'border-brand-200 bg-brand-50 text-brand-700 dark:bg-brand-500/10'} disabled:opacity-50`}>
                      {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <Input value={cfg.labels[i.path] ?? ''} placeholder={i.label} maxLength={40} disabled={!editable} aria-label={`Nombre de ${i.label}`}
                      onChange={(e) => rename(i.path, e.target.value)} className="h-8 text-sm" />
                    {!i.ready && <span className="shrink-0 text-[0.625rem] text-slate-400 uppercase">en construcción</span>}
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
