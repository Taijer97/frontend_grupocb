import { useQuery } from '@tanstack/react-query'
import { Eye, EyeOff, LockKeyhole, User } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ThemeButton } from '../components/ThemeToggle'
import { Button, ErrorBox, Field, Input } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'

const LAST_USER = 'gnsis.lastUser'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState(() => localStorage.getItem(LAST_USER) ?? '')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const [remember, setRemember] = useState(() => localStorage.getItem(LAST_USER) !== null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const info = useQuery({
    queryKey: ['auth-info'],
    queryFn: () => api<{ data: { dev_login: boolean } }>('/auth/info').then((r) => r.data),
    staleTime: Infinity,
  })

  const from = (location.state as { from?: string } | null)?.from ?? '/'
  if (user) return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username.trim(), password)
      if (remember) localStorage.setItem(LAST_USER, username.trim())
      else localStorage.removeItem(LAST_USER)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err)
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false)

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-canvas p-4">
      {/* Fondo sobrio con los colores de la marca */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 -left-40 size-[34rem] rounded-full bg-[#1a56c4]/15 blur-3xl dark:bg-[#1a56c4]/25" />
        <div className="absolute -right-32 -bottom-40 size-[30rem] rounded-full bg-[#5cb82e]/15 blur-3xl dark:bg-[#5cb82e]/15" />
      </div>
      <ThemeButton className="absolute top-4 right-4" />

      <main className="relative w-full max-w-[380px]">
        <form onSubmit={onSubmit} className="rounded-2xl border border-slate-200 bg-surface/95 px-7 py-8 shadow-xl shadow-black/5 backdrop-blur sm:px-8">
          <div className="mb-7 flex flex-col items-center text-center">
            <img src="/grupocb-isotipo.png" alt="" className="h-16 w-auto dark:rounded-xl dark:bg-white dark:p-1.5" />
            <div className="mt-3 text-[26px] leading-none font-extrabold tracking-tight italic">
              <span className="text-[#0f2a5c] dark:text-white">GRUPO</span><span className="text-[#1a56c4] dark:text-sky-400">CB</span>
            </div>
            <div className="mt-1.5 text-[10px] font-semibold tracking-[0.28em] text-slate-500">GRUPO EMPRESARIAL</div>
          </div>

          {info.data?.dev_login && (
            <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Acceso de desarrollo activo en este servidor. No usar en producción.
            </p>
          )}
          <ErrorBox error={error} />

          <Field label="Usuario" className="mb-3">
            <div className="relative">
              <User size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input className="h-10 pl-9" autoFocus={!username} autoComplete="username" value={username}
                onChange={(e) => setUsername(e.target.value)} required />
            </div>
          </Field>
          <Field label="Contraseña" className="mb-2">
            <div className="relative">
              <LockKeyhole size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input className="h-10 px-9" type={show ? 'text' : 'password'} autoFocus={!!username} autoComplete="current-password"
                value={password} onChange={(e) => setPassword(e.target.value)} onKeyUp={onKey} onKeyDown={onKey} required />
              <button type="button" tabIndex={-1} onClick={() => setShow((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                title={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Field>
          {caps && <p className="mb-2 text-xs text-amber-700">Bloq Mayús está activado.</p>}

          <label className="mt-3 mb-5 flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="accent-brand-600" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Recordar usuario
          </label>

          <Button type="submit" className="h-10 w-full" disabled={busy}>
            {busy ? 'Ingresando…' : 'Iniciar sesión'}
          </Button>
        </form>
        <p className="mt-5 text-center text-xs text-slate-400">© {new Date().getFullYear()} Grupo CB</p>
      </main>
    </div>
  )
}
