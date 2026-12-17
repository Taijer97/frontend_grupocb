import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { dismiss, useToasts } from '../lib/toast'

const STYLE = {
  success: { icon: CheckCircle2, cls: 'border-brand-200 text-brand-700', iconCls: 'text-brand-600' },
  error: { icon: XCircle, cls: 'border-red-200 text-red-700', iconCls: 'text-red-600' },
  info: { icon: Info, cls: 'border-slate-200 text-slate-700', iconCls: 'text-sky-600' },
}

export default function Toaster() {
  const toasts = useToasts()
  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-[60] md:bottom-4 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const s = STYLE[t.kind]
        const Icon = s.icon
        return (
          <div key={t.id} role="status"
            className={`toast-in pointer-events-auto flex items-start gap-2 rounded-lg border bg-surface px-3 py-2.5 text-sm shadow-lg ${s.cls}`}>
            <Icon size={18} className={`mt-0.5 shrink-0 ${s.iconCls}`} />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{t.message}</div>
              {t.detail && <div className="text-xs text-slate-500">{t.detail}</div>}
            </div>
            <button className="rounded p-0.5 text-slate-400 hover:text-slate-600" onClick={() => dismiss(t.id)} aria-label="Cerrar aviso">
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
