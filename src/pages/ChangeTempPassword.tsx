import { useMutation } from '@tanstack/react-query'
import { Eye, EyeOff, KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ThemeButton } from '../components/ThemeToggle'
import { Button, ErrorBox, Field, Input } from '../components/ui'
import { api } from '../lib/api'
import { MIN_PASSWORD, useAuth } from '../lib/auth'
import { toast } from '../lib/toast'

/** Entró con una contraseña provisional: antes de usar el sistema crea la suya. */
export default function ChangeTempPassword() {
  const { user, logout, passwordChanged } = useAuth()
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const tooShort = next !== '' && next.length < MIN_PASSWORD
  const mismatch = confirm !== '' && next !== confirm
  const save = useMutation({
    mutationFn: () => api<{ data: { access_token: string } }>('/auth/password', { method: 'PUT', body: { new: next } }),
    onSuccess: async (r) => {
      await passwordChanged(r.data.access_token)
      toast.success('Contraseña creada', 'Úsala desde ahora para iniciar sesión.')
    },
  })
  const submit = (e: FormEvent) => { e.preventDefault(); if (next.length >= MIN_PASSWORD && next === confirm) save.mutate() }
  const type = show ? 'text' : 'password'

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-canvas p-4">
      <ThemeButton className="absolute top-4 right-4" />
      <main className="w-full max-w-[400px]">
        <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-surface px-7 py-8 shadow-xl shadow-black/5 sm:px-8">
          <div className="mb-5 flex flex-col items-center text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"><KeyRound size={22} /></span>
            <h1 className="mt-3 text-lg font-bold">Crea tu nueva contraseña</h1>
            <p className="mt-1 text-sm text-slate-500">
              Hola, {user?.firstname}. Tu contraseña es provisional o muy fácil de adivinar; para continuar elige una que solo tú conozcas.
            </p>
          </div>
          <ErrorBox error={save.error} />
          <Field label="Nueva contraseña" className="mb-3" error={tooShort ? `Mínimo ${MIN_PASSWORD} caracteres` : undefined}>
            <div className="relative">
              <Input className="h-10 pr-10" type={type} autoFocus autoComplete="new-password" minLength={MIN_PASSWORD} maxLength={64} required
                value={next} onChange={(e) => setNext(e.target.value)} />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                title={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </Field>
          <Field label="Repítela" className="mb-5" error={mismatch ? 'No coincide' : undefined}>
            <Input className="h-10" type={type} autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" className="h-10 w-full" disabled={save.isPending || next.length < MIN_PASSWORD || next !== confirm}>
            {save.isPending ? 'Guardando…' : 'Guardar y entrar'}
          </Button>
          <button type="button" onClick={logout} className="mt-4 w-full text-center text-xs text-slate-500 hover:text-slate-700">Salir</button>
        </form>
      </main>
    </div>
  )
}
