import { useMutation, useQuery } from '@tanstack/react-query'
import { Building2, Check, Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Button, ErrorBox, Field, Input, PageHeader } from '../components/ui'
import { useTabDirty } from '../lib/tabs'
import { api, tokenStore } from '../lib/api'
import { MIN_PASSWORD, useAuth } from '../lib/auth'
import { fmtDate } from '../lib/format'
import { toast } from '../lib/toast'

interface ProfileData {
  id: number
  username: string
  nickname: string | null
  firstname: string
  lastpatname: string
  lastmatname: string
  fullname: string
  email: string
  idn: string | null
  phone_mobile: string | null
  city: string
  address: string
  active: boolean
  add_time: string | null
  upd_time: string | null
  is_admin: boolean
  roles: string[]
  access: { store: string; role: string; is_default: boolean }[]
}

type Editable = Pick<ProfileData, 'firstname' | 'lastpatname' | 'lastmatname' | 'email' | 'city' | 'address'> & { phone_mobile: string }

const toForm = (p: ProfileData): Editable => ({
  firstname: p.firstname, lastpatname: p.lastpatname, lastmatname: p.lastmatname, email: p.email,
  phone_mobile: p.phone_mobile ?? '', city: p.city, address: p.address,
})

/** Mi perfil: datos propios, tiendas y roles asignados, y cambio de contraseña. */
export default function Profile() {
  const q = useQuery({
    queryKey: ['auth-profile'],
    queryFn: () => api<{ data: ProfileData }>('/auth/profile').then((r) => r.data),
  })
  if (q.error) return <div className="p-6"><ErrorBox error={q.error} /></div>
  if (!q.data) return <div className="p-6 text-sm text-slate-500">Cargando…</div>
  return <ProfileView key={q.data.upd_time ?? ''} data={q.data} onSaved={() => q.refetch()} />
}

function ProfileView({ data, onSaved }: { data: ProfileData; onSaved: () => void }) {
  const initials = data.fullname.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <PageHeader title="Mi perfil" subtitle="Tus datos, accesos y contraseña." />

      {/* Cabecera */}
      <section className="mb-5 flex flex-col gap-4 rounded-xl border border-slate-200 bg-surface p-5 sm:flex-row sm:items-center">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-brand-100 text-xl font-semibold text-brand-700">{initials}</span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold text-slate-900">{data.fullname}</h2>
          <p className="truncate text-sm text-slate-500">@{data.username}{data.email && data.email !== data.username ? ` · ${data.email}` : ''}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {data.is_admin && <Chip tone="brand"><ShieldCheck size={12} /> Administrador del sistema</Chip>}
            {data.roles.map((r) => <Chip key={r}>{r}</Chip>)}
            {!data.roles.length && !data.is_admin && <Chip>Sin rol asignado</Chip>}
          </div>
        </div>
        <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-1 sm:text-right">
          <div><dt className="text-slate-400">Usuario desde</dt><dd className="font-medium text-slate-700">{data.add_time ? fmtDate(data.add_time) : '—'}</dd></div>
          <div><dt className="text-slate-400">Última actualización</dt><dd className="font-medium text-slate-700">{data.upd_time ? fmtDate(data.upd_time) : '—'}</dd></div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_21.25rem]">
        <PersonalForm data={data} onSaved={onSaved} />
        <div className="space-y-5">
          <Card title="Tiendas y roles" icon={<Building2 size={16} />}>
            {data.access.length ? (
              <ul className="divide-y divide-slate-100">
                {data.access.map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-800">{a.store}</span>
                      <span className="block truncate text-xs text-slate-500">{a.role}</span>
                    </span>
                    {a.is_default && <Chip tone="brand">Principal</Chip>}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-500">No tienes tiendas asignadas.</p>}
            <p className="mt-3 text-xs text-slate-400">Los accesos los asigna un administrador.</p>
          </Card>
          <PasswordForm />
        </div>
      </div>
    </div>
  )
}

function PersonalForm({ data, onSaved }: { data: ProfileData; onSaved: () => void }) {
  const { refresh } = useAuth()
  const [f, setF] = useState<Editable>(() => toForm(data))
  const dirty = JSON.stringify(f) !== JSON.stringify(toForm(data))
  useTabDirty(dirty)
  const save = useMutation({
    mutationFn: () => api('/auth/profile', { method: 'PUT', body: { ...f, phone_mobile: f.phone_mobile || null } }),
    onSuccess: async () => {
      toast.success('Perfil actualizado')
      await refresh()
      onSaved()
    },
  })
  const set = (k: keyof Editable) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }

  return (
    <Card title="Datos personales" icon={<UserRound size={16} />}>
      <form onSubmit={submit}>
        <ErrorBox error={save.error} />
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-3">
          <Field label="Nombres"><Input value={f.firstname} onChange={set('firstname')} required maxLength={32} /></Field>
          <Field label="Apellido paterno"><Input value={f.lastpatname} onChange={set('lastpatname')} maxLength={32} /></Field>
          <Field label="Apellido materno"><Input value={f.lastmatname} onChange={set('lastmatname')} maxLength={32} /></Field>
          <Field label="Usuario"><Input value={data.username} disabled /></Field>
          <Field label="DNI"><Input value={data.idn ?? '—'} disabled /></Field>
          <Field label="Celular"><Input value={f.phone_mobile} onChange={set('phone_mobile')} inputMode="tel" maxLength={16} /></Field>
          <Field label="Email" className="sm:col-span-3"><Input type="email" value={f.email} onChange={set('email')} required maxLength={128} /></Field>
          <Field label="Ciudad"><Input value={f.city} onChange={set('city')} maxLength={32} /></Field>
          <Field label="Dirección" className="sm:col-span-2"><Input value={f.address} onChange={set('address')} maxLength={256} /></Field>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-400">Usuario y DNI los cambia un administrador.</p>
          <div className="flex gap-2">
            {dirty && <Button type="button" variant="secondary" onClick={() => setF(toForm(data))}>Descartar</Button>}
            <Button type="submit" disabled={!dirty || save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar cambios'}</Button>
          </div>
        </div>
      </form>
    </Card>
  )
}

function PasswordForm() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const mismatch = confirm !== '' && next !== confirm
  const tooShort = next !== '' && next.length < MIN_PASSWORD
  const save = useMutation({
    mutationFn: () => api<{ data: { access_token: string } | null }>('/auth/password', { method: 'PUT', body: { current, new: next } }),
    onSuccess: (r) => {
      if (r.data?.access_token) tokenStore.set(r.data.access_token)
      toast.success('Contraseña cambiada', 'Se cerró tu sesión en los demás equipos. Úsala la próxima vez que entres.')
      setCurrent(''); setNext(''); setConfirm('')
    },
  })
  const submit = (e: FormEvent) => { e.preventDefault(); if (!mismatch && !tooShort) save.mutate() }
  const type = show ? 'text' : 'password'

  return (
    <Card title="Cambiar contraseña" icon={<KeyRound size={16} />}
      action={<button type="button" onClick={() => setShow((s) => !s)} className="rounded p-1 text-slate-400 hover:text-slate-600"
        title={show ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>}>
      <form onSubmit={submit} className="space-y-3">
        <ErrorBox error={save.error} />
        <Field label="Contraseña actual"><Input type={type} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required /></Field>
        <Field label="Nueva contraseña" error={tooShort ? `Mínimo ${MIN_PASSWORD} caracteres` : undefined}>
          <Input type={type} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={64} />
        </Field>
        <Field label="Repetir nueva contraseña" error={mismatch ? 'No coincide' : undefined}>
          <Input type={type} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </Field>
        <Button type="submit" className="w-full" disabled={save.isPending || !current || !next || !confirm || mismatch || tooShort}>
          {save.isPending ? 'Cambiando…' : <><Check size={15} /> Cambiar contraseña</>}
        </Button>
      </form>
    </Card>
  )
}

function Card({ title, icon, action, children }: { title: string; icon: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-surface p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><span className="text-slate-400">{icon}</span>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function Chip({ tone, children }: { tone?: 'brand'; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ${tone === 'brand' ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'}`}>
      {children}
    </span>
  )
}
