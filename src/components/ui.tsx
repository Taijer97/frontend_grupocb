import { Inbox, SlidersHorizontal, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useEffect, useId, useState, type ComponentPropsWithRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { useTabDirty } from '../lib/tabs'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white shadow-xs hover:brightness-110 disabled:opacity-50 disabled:hover:brightness-100',
  secondary: 'bg-surface text-slate-700 border border-slate-300 shadow-xs hover:bg-slate-50 disabled:opacity-50',
  danger: 'bg-danger text-white shadow-xs hover:brightness-110 disabled:opacity-50',
  ghost: 'text-slate-600 hover:bg-slate-100 disabled:opacity-40',
}

export function Button({ variant = 'primary', className, ...props }: ComponentPropsWithRef<'button'> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas disabled:cursor-not-allowed',
        variants[variant],
        className,
      )}
    />
  )
}

const fieldCls =
  'h-10 sm:h-9 w-full min-w-0 rounded-lg border border-slate-300 bg-surface px-3 text-base sm:text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/15 disabled:bg-slate-50 disabled:text-slate-500'

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(fieldCls, className)} />
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(fieldCls, className)} />
}

export function Field({ label, error, children, className }: { label: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-xs font-medium text-slate-700">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  )
}

export function Badge({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', ok ? 'bg-brand-50 text-brand-700 ring-brand-600/20' : 'bg-slate-100 text-slate-500 ring-slate-500/15')}>
      {children}
    </span>
  )
}

const modalStack: string[] = []
/** Hay un diálogo a la vista (los de pestañas ocultas no cuentan). */
export const modalIsOpen = () => modalStack.length > 0

export function Modal({ title, open, onClose, children, footer, wide }: {
  title: string
  open: boolean
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean | 'xl'
}) {
  const id = useId()
  // Lo escrito en una ventana también cuenta como «sin guardar» en su pestaña (buscar dentro de ella, no)
  const [typed, setTyped] = useState(false)
  if (!open && typed) setTyped(false)
  useTabDirty(open && typed)
  useEffect(() => {
    if (!open) return
    modalStack.push(id)
    // Escape cierra solo el diálogo de encima (puede haber uno abierto sobre otro).
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && modalStack.at(-1) === id && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      modalStack.splice(modalStack.indexOf(id), 1)
    }
  }, [open, onClose, id])

  if (!open) return null
  // En un portal: un diálogo abierto desde otro no queda atrapado en la animación (transform) del primero.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-start sm:overflow-y-auto sm:p-4 sm:pt-16" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className={cx(
          'pop-in flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-slate-200 bg-surface shadow-2xl sm:max-h-none sm:rounded-2xl',
          wide === 'xl' ? 'sm:max-w-6xl' : wide ? 'sm:max-w-3xl' : 'sm:max-w-md',
        )}
        onMouseDown={(e) => e.stopPropagation()}
        onInput={(e) => { if (!typed && !/^buscar/i.test((e.target as HTMLInputElement).placeholder ?? '')) setTyped(true) }}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-slate-300 sm:hidden" aria-hidden />
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <h2 className="min-w-0 truncate text-base font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:overflow-visible sm:px-6 sm:py-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:rounded-b-2xl sm:px-6 sm:pb-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmDialog({ open, message, onConfirm, onCancel, busy, confirmLabel = 'Eliminar' }: {
  open: boolean
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean
}) {
  return (
    <Modal
      title="Confirmar"
      open={open}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>{confirmLabel}</Button>
        </>
      }
    >
      <p className="text-sm">{message}</p>
    </Modal>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 hidden text-sm text-slate-500 sm:block">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  )
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
      {error instanceof Error ? error.message : 'Ocurrió un error'}
    </div>
  )
}


export function Pager({ page, total, pageSize, onPage, noun }: {
  page: number
  total: number
  pageSize: number
  onPage: (p: number) => void
  noun: [string, string]
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-sm text-slate-500 sm:px-4 sm:py-2.5">
      <span>{total.toLocaleString('es-PE')} {total === 1 ? noun[0] : noun[1]}</span>
      <div className="flex items-center gap-2">
        <Button variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Anterior">‹</Button>
        <span className="whitespace-nowrap"><span className="hidden sm:inline">Página {page} de {pages}</span><span className="sm:hidden">{page} / {pages}</span></span>
        <Button variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Siguiente">›</Button>
      </div>
    </div>
  )
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** Filas grises animadas mientras carga una tabla. */
export function SkeletonRows({ cols, rows = 6 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} className="border-t border-slate-100" aria-hidden>
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="px-3 py-3">
              <div className="h-3 animate-pulse rounded bg-slate-200" style={{ width: `${45 + ((r * 7 + c * 13) % 45)}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

/** Mensaje de tabla vacía, con ícono y una acción opcional. */
export function EmptyRow({ cols, children, action }: { cols: number; children: ReactNode; action?: ReactNode }) {
  return (
    <tr>
      <td colSpan={cols} className="px-3 py-12 text-center text-sm text-slate-500">
        <Inbox size={28} className="mx-auto mb-2 text-slate-300" />
        <div>{children}</div>
        {action && <div className="mt-3">{action}</div>}
      </td>
    </tr>
  )
}

/**
 * Filtros secundarios: en pantallas anchas se muestran en línea (display: contents, así forman parte
 * de la grilla o fila del padre); en celular quedan detrás de un botón «Filtros» con el número de activos.
 */
export function MoreFilters({ active = 0, children }: { active?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="col-span-full inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-surface text-sm font-medium text-slate-700 shadow-xs sm:hidden">
        <SlidersHorizontal size={15} /> {open ? 'Ocultar filtros' : 'Filtros'}
        {active > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{active}</span>}
      </button>
      <div className={cx(open ? 'col-span-full grid w-full gap-2' : 'hidden', 'sm:contents')}>{children}</div>
    </>
  )
}

/** Cuenta los filtros con valor (para el botón «Filtros» en celular). */
export const countActive = (...values: unknown[]) => values.filter((v) => v !== '' && v !== null && v !== undefined && v !== false).length
