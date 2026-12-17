import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from './ui'

/**
 * Barra fija al pie de los formularios de registro: muestra el total, lo que falta para poder
 * registrar y el botón. Ctrl+Enter registra; avisa antes de cerrar la pestaña con datos sin guardar.
 */
export default function FormFooter({ problems, busy, label, busyLabel = 'Registrando…', summary, dirty, disabled }: {
  problems: string[]
  busy: boolean
  label: string
  busyLabel?: string
  summary?: ReactNode
  dirty?: boolean
  disabled?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        ref.current?.closest('form')?.requestSubmit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!dirty || busy) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty, busy])

  const ok = problems.length === 0
  const [open, setOpen] = useState(false)  // en celular no hay «title» al pasar el mouse: se toca para ver la lista
  return (
    <div ref={ref}
      className="sticky -bottom-4 z-10 -mx-4 mt-4 -mb-4 md:-bottom-6 lg:-bottom-8 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-surface/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.04)] backdrop-blur md:-mx-6 md:-mb-6 md:px-6 lg:-mx-8 lg:-mb-8 lg:px-8">
      <div className="min-w-0 flex-1 text-sm max-sm:basis-full">
        {ok ? (
          <span className="flex items-center gap-1.5 text-brand-700"><CheckCircle2 size={16} /> Listo para registrar</span>
        ) : (
          <>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
              className="flex w-full min-w-0 items-center gap-1.5 text-left text-amber-700" title={problems.join('\n')}>
              <AlertCircle size={16} className="shrink-0" />
              <span className="truncate">{problems[0]}</span>
              {problems.length > 1 && <span className="shrink-0 rounded-full bg-amber-100 px-1.5 text-xs dark:bg-amber-500/20">+{problems.length - 1}</span>}
            </button>
            {open && problems.length > 1 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-6 text-xs text-amber-700">
                {problems.slice(1).map((p) => <li key={p}>{p}</li>)}
              </ul>
            )}
          </>
        )}
      </div>
      {summary && <div className="text-sm max-sm:flex-1">{summary}</div>}
      <Button type="submit" className="px-6 py-2 max-sm:ml-auto" disabled={busy || !ok || disabled} title="Ctrl + Enter">
        {busy ? busyLabel : label}
      </Button>
    </div>
  )
}
