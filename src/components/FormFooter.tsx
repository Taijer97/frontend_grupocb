import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Modal } from './ui'

/**
 * Barra fija al pie de los formularios de registro: muestra el total, lo que falta para poder
 * registrar y el botón; avisa antes de cerrar la pestaña con datos sin guardar.
 *
 * Para que nada se registre por accidente:
 * - Enter en un campo NO envía el formulario (el navegador lo haría apenas el formulario está completo).
 * - El botón (o Ctrl+Enter) solo abre una confirmación con el resumen; se registra al aceptarla.
 */
export default function FormFooter({ problems, busy, label, busyLabel = 'Registrando…', summary, details, dirty, disabled }: {
  problems: string[]
  busy: boolean
  label: string
  busyLabel?: string
  summary?: ReactNode
  /** Datos que se muestran en la confirmación (socio, n.º de documento, cuotas…) */
  details?: [string, ReactNode][]
  dirty?: boolean
  disabled?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [confirming, setConfirming] = useState(false)
  const ok = problems.length === 0
  const canSubmit = ok && !busy && !disabled
  const canRef = useRef(canSubmit)
  canRef.current = canSubmit

  useEffect(() => {
    const form = ref.current?.closest('form')
    if (!form) return
    // Enter en un campo: sin envío implícito (los buscadores y listas siguen recibiendo su Enter)
    const onFormKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && (t.tagName === 'INPUT' || t.tagName === 'SELECT')) e.preventDefault()
    }
    form.addEventListener('keydown', onFormKey)
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && canRef.current) {
        e.preventDefault()
        setConfirming(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => { form.removeEventListener('keydown', onFormKey); window.removeEventListener('keydown', onKey) }
  }, [])

  // al terminar de registrar (o si falla) se cierra la confirmación
  useEffect(() => { if (!busy) setConfirming(false) }, [busy])

  const submit = () => ref.current?.closest('form')?.requestSubmit()

  useEffect(() => {
    if (!dirty || busy) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty, busy])

  const [open, setOpen] = useState(false)  // en celular no hay «title» al pasar el mouse: se toca para ver la lista
  return (
    <div ref={ref}
      className="sticky -bottom-4 z-10 -mx-4 mt-4 -mb-4 md:-bottom-6 lg:-bottom-8 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-surface/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.04)] backdrop-blur md:-mx-6 md:-mb-6 md:px-6 lg:-mx-8 lg:-mb-8 lg:px-8">
      <div className={`min-w-0 flex-1 text-sm ${summary || open ? 'max-sm:basis-full' : ''}`}>
        {ok ? (
          <span className="flex items-center gap-1.5 text-brand-700"><CheckCircle2 size={16} /> Listo para registrar</span>
        ) : (
          <>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
              className="flex w-full min-w-0 items-center gap-1.5 text-left text-amber-700 max-sm:py-1.5" title={problems.join('\n')}>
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
      <Button type="button" className="px-6 py-2 max-sm:ml-auto" disabled={!canSubmit} title="Ctrl + Enter" onClick={() => setConfirming(true)}>
        {busy ? busyLabel : label}
      </Button>
      <Modal open={confirming} title={`¿${label}?`} onClose={() => !busy && setConfirming(false)}
        footer={<>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Revisar</Button>
          <Button type="button" autoFocus disabled={busy} onClick={submit}>{busy ? busyLabel : `Sí, ${label.charAt(0).toLowerCase()}${label.slice(1)}`}</Button>
        </>}>
        <div className="space-y-2 text-sm">
          {details && details.length > 0 && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {details.map(([k, v]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>
          )}
          {summary && <div className="rounded-md bg-slate-50 px-3 py-2">{summary}</div>}
          <p className="text-slate-600">Revisa los datos antes de confirmar.</p>
        </div>
      </Modal>
    </div>
  )
}
