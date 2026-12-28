import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtDateTime } from '../lib/format'
import { useLiveStatus, type LiveNotification } from '../lib/realtime'

interface Notifications { data: (LiveNotification & { unread: boolean; own: boolean })[]; unread: number; mode: string }

const ICON = {
  ok: <CheckCircle2 size={16} className="text-emerald-600" />,
  bad: <XCircle size={16} className="text-red-600" />,
  warn: <TriangleAlert size={16} className="text-amber-600" />,
  info: <Info size={16} className="text-brand-600" />,
}

export default function NotificationBell() {
  const qc = useQueryClient()
  const nav = useNavigate()
  const { status, mode } = useLiveStatus()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api<Notifications>('/notifications'), staleTime: 60_000 })
  const seen = useMutation({
    mutationFn: () => api('/notifications/seen', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey) }
  }, [open])

  const unread = q.data?.unread ?? 0
  const toggle = () => {
    setOpen((o) => !o)
    if (!open && unread) seen.mutate()
  }
  const live = status === 'live'
  const statusText = live ? `En vivo${mode === 'redis' ? ' · Redis' : ''}` : status === 'connecting' ? 'Conectando…' : 'Sin conexión en vivo'

  return (
    <div ref={ref} className="relative">
      <button data-tour="bell" onClick={toggle} aria-expanded={open} aria-haspopup="menu" aria-label={`Avisos${unread ? ` (${unread} sin leer)` : ''}`}
        title={statusText}
        className="relative grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[0.625rem] leading-none font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
        <span className={`absolute right-1.5 bottom-1.5 size-1.5 rounded-full ${live ? 'bg-emerald-500' : status === 'connecting' ? 'bg-amber-400' : 'bg-slate-300'}`} />
      </button>
      {open && (
        <div role="menu" className="pop-in absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
            <span className="text-sm font-semibold text-slate-900">Avisos</span>
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className={`size-1.5 rounded-full ${live ? 'bg-emerald-500' : status === 'connecting' ? 'bg-amber-400' : 'bg-slate-300'}`} />
              {statusText}
            </span>
          </div>
          <div className="max-h-96 overflow-y-auto p-1.5">
            {q.isLoading && <p className="px-2.5 py-6 text-center text-sm text-slate-500">Cargando…</p>}
            {q.data && !q.data.data.length && <p className="px-2.5 py-6 text-center text-sm text-slate-500">No tienes avisos.</p>}
            {q.data?.data.map((n) => (
              <button key={n.id} role="menuitem" disabled={!n.link}
                onClick={() => { if (n.link) { setOpen(false); nav(n.link) } }}
                className={`flex w-full gap-2.5 rounded-lg px-2.5 py-2 text-left ${n.link ? 'hover:bg-slate-50' : 'cursor-default'} ${n.unread ? 'bg-brand-50/60' : ''}`}>
                <span className="mt-0.5 shrink-0">{ICON[n.tone] ?? ICON.info}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">{n.title}</span>
                  {n.body && <span className="mt-0.5 block text-xs break-words text-slate-600">{n.body}</span>}
                  <span className="mt-1 block text-[0.6875rem] text-slate-400">
                    {fmtDateTime(n.at)}{n.own && <span className="ml-1.5 rounded bg-slate-100 px-1 text-slate-500">Enviado por ti</span>}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
