import { ArrowRight, Check, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { runGuide, useFirstSteps, useGuide, useTasks, type Task } from '../lib/firstSteps'
import { toast } from '../lib/toast'
import Guide, { findTarget } from './Guide'
import { Button } from './ui'

/** Tarjeta de Inicio: tareas según el rol. Cada una abre su pantalla y la explica. */
export function FirstStepsCard() {
  const tasks = useTasks()
  const { state, setHidden } = useFirstSteps()
  const [all, setAll] = useState(false) // en el celular se ve solo la siguiente
  if (!state || state.hidden || tasks.length === 0) return null
  const isDone = (t: Task) => state.done.includes(t.id)
  const count = tasks.filter(isDone).length
  const next = tasks.find((t) => !isDone(t))
  return (
    <section data-tour="pasos" aria-labelledby="pasos-titulo" className="mb-5 rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="pasos-titulo" className="text-sm font-semibold text-slate-900">{next ? 'Primeros pasos' : 'Terminaste tus primeros pasos'}</h2>
          <p className="text-xs text-slate-500">{next ? 'Cada tarea abre su pantalla y te explica qué llenar. No registra nada.' : 'Puedes repetir cualquiera o quitar esta tarjeta.'}</p>
        </div>
        <span className="pt-0.5 text-xs whitespace-nowrap text-slate-500 tabular-nums">{count} de {tasks.length}</span>
        <button type="button" onClick={() => setHidden(true)} aria-label="Quitar «Primeros pasos»" title="Quitar (vuelve desde tu menú)"
          className="-mt-2 -mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={16} /></button>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Avance" aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={count}>
        <div className="h-full rounded-full bg-brand-600 motion-safe:transition-[width]" style={{ width: `${(count / tasks.length) * 100}%` }} />
      </div>
      <ol className="mt-3 grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
        {tasks.map((t, i) => (
          <li key={t.id} className={all || t === next ? '' : 'max-sm:hidden'}>
            <button type="button" onClick={() => runGuide(t)}
              className={`flex h-full w-full items-center gap-2.5 rounded-lg border p-2.5 text-left transition hover:border-brand-500 ${t === next ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
              <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${isDone(t) ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {isDone(t) ? <Check size={14} aria-label="Hecho" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-tight font-medium text-slate-800">{t.label}</span>
                <span className="block text-xs text-slate-500">{t.hint}</span>
              </span>
              {t === next && <ArrowRight size={15} className="shrink-0 text-brand-700" />}
            </button>
          </li>
        ))}
      </ol>
      {tasks.length > 1 && (
        <Button type="button" variant="ghost" className="mt-1 w-full sm:hidden" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Ver menos' : `Ver las ${tasks.length} tareas`}
        </Button>
      )}
    </section>
  )
}

/** Abre la pantalla de la tarea elegida, espera a que cargue y muestra su guía. */
export function GuideRunner({ pathname }: { pathname: string }) {
  const task = useGuide()
  const navigate = useNavigate()
  const { complete } = useFirstSteps()
  const [ready, setReady] = useState<Task | null>(null)

  // `clean`: abre la pantalla sin la ficha o los filtros que hubieran quedado en su pestaña
  useEffect(() => { if (task) navigate(task.path, { state: { clean: true } }) }, [task]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!task || pathname !== task.path) return
    const t0 = Date.now()
    const t = setInterval(() => {
      if (task.steps.some((s) => findTarget(s.target))) { clearInterval(t); setReady(task) }
      else if (Date.now() - t0 > 8000) { clearInterval(t); runGuide(null); toast.error('No se pudo mostrar la guía', 'La pantalla no terminó de cargar.') }
    }, 250)
    return () => clearInterval(t)
  }, [task, pathname])
  useEffect(() => () => runGuide(null), []) // al cerrar sesión no queda pendiente

  if (!task || ready !== task || pathname !== task.path) return null
  return (
    <Guide key={task.id} steps={task.steps}
      endActions={{ stay: 'Quedarme aquí', leave: 'Volver a Inicio', onLeave: () => navigate('/') }}
      onClose={(completed) => {
        document.querySelector('main')?.scrollTo({ top: 0 })
        if (completed) complete(task.id)
        setReady(null)
        runGuide(null)
      }} />
  )
}
