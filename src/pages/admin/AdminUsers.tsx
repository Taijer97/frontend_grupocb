import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, KeyRound, Pencil, Plus, RefreshCw, Search, Trash2, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Badge, Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Select, useDebounced } from '../../components/ui'
import UbigeoPicker from '../../components/UbigeoPicker'
import { ApiError, api } from '../../lib/api'
import { MIN_PASSWORD, useAuth } from '../../lib/auth'
import { useStores } from '../../lib/catalog'
import { UI, useCan } from '../../lib/permissions'
import { toast } from '../../lib/toast'
import { fmtDateTime } from '../../lib/format'
import type { AccessRow, AdminUser, AdminUserInput, AdminUserRow, ApiList, ApiResponse, Role, Ubigeo } from '../../lib/types'

export const useRoles = () =>
  useQuery({ queryKey: ['admin', 'roles'], queryFn: () => api<ApiList<Role>>('/admin/roles').then((r) => r.data) })

export default function AdminUsers() {
  const can = useCan()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const roleId = params.get('rol') ?? ''
  const withoutRole = params.get('sin-rol') === '1'
  const status = params.get('estado') ?? 'activos'
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const roles = useRoles()

  const setParam = (k: string, v: string) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true })

  const list = useQuery({
    queryKey: ['admin', 'users', { q, roleId, withoutRole, status }],
    queryFn: () => api<ApiList<AdminUserRow>>('/admin/users', {
      query: { q, role_id: roleId || undefined, without_role: withoutRole || undefined, active: status === 'todos' ? undefined : status === 'activos' },
    }),
  })

  return (
    <>
      <PageHeader title="Usuarios" subtitle="Quién entra al sistema, en qué tiendas y con qué rol"
        actions={can([UI.usuarios], 'add') && <Button data-tour="usuario-nuevo" onClick={() => setEditing('new')}><UserPlus size={16} /> Nuevo usuario</Button>} />
      <div data-tour="usuario-buscar" className="mb-3 flex flex-wrap items-end gap-2">
        <div className="relative w-full max-w-sm">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="Buscar por nombre, usuario, email o DNI…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-auto" value={status} onChange={(e) => setParam('estado', e.target.value === 'activos' ? '' : e.target.value)} aria-label="Estado">
          <option value="activos">Activos</option><option value="inactivos">Inactivos</option><option value="todos">Todos</option>
        </Select>
        <Select className="w-auto" value={withoutRole ? 'none' : roleId} aria-label="Rol"
          onChange={(e) => setParams((p) => {
            const n = new URLSearchParams(p); n.delete('rol'); n.delete('sin-rol')
            if (e.target.value === 'none') n.set('sin-rol', '1'); else if (e.target.value) n.set('rol', e.target.value)
            return n
          }, { replace: true })}>
          <option value="">Todos los roles</option>
          <option value="none">Sin rol</option>
          {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Nombre</th><th className="px-3 py-2">Usuario</th><th className="px-3 py-2">Rol</th>
              <th className="px-3 py-2">Tiendas</th><th className="px-3 py-2">Estado</th><th className="w-12" />
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((u) => (
              <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2">
                  <div className="font-medium">{u.fullname}</div>
                  <div className="text-xs text-slate-500">{u.idn ? `DNI ${u.idn}` : 'Sin DNI'}{u.phone_mobile ? ` · ${u.phone_mobile}` : ''}</div>
                </td>
                <td className="px-3 py-2">
                  <div>{u.nickname || '—'}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </td>
                <td className="px-3 py-2">{u.roles.length ? u.roles.join(', ') : <span className="text-amber-700">Sin rol</span>}</td>
                <td className="px-3 py-2 text-slate-600">{u.stores.length > 2 ? `${u.stores.slice(0, 2).join(', ')} y ${u.stores.length - 2} más` : u.stores.join(', ') || '—'}</td>
                <td className="px-3 py-2"><Badge ok={u.active}>{u.active ? 'Activo' : 'Inactivo'}</Badge></td>
                <td className="px-3 py-2 text-right">
                  <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(u.id)} title="Ver y editar"><Pencil size={15} /></button>
                </td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={6}>No hay usuarios con esos filtros.</EmptyRow>}
          </tbody>
        </table>
        {list.data && <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">{list.data.total} usuario(s)</p>}
      </div>
      {editing && <UserForm key={editing} id={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onCreated={(id) => setEditing(id)} />}
    </>
  )
}

const emptyUser: AdminUserInput = {
  firstname: '', lastpatname: '', lastmatname: '', nickname: null, email: '', idn: null, phone_mobile: null,
  city: '', address: '', ubigeo_id: null, active: true, password: '',
}

function UserForm({ id, onClose, onCreated }: { id: number | null; onClose: () => void; onCreated: (id: number) => void }) {
  const qc = useQueryClient()
  const can = useCan()
  const { user: me } = useAuth()
  const detail = useQuery({
    queryKey: ['admin', 'user', id],
    queryFn: () => api<ApiResponse<AdminUser>>(`/admin/users/${id}`).then((r) => r.data),
    enabled: id !== null,
  })
  const loaded = detail.data
  const [form, setForm] = useState<AdminUserInput | null>(id === null ? emptyUser : null)
  const [ubigeo, setUbigeo] = useState<Ubigeo | null>(null)
  const [pwOpen, setPwOpen] = useState(false)
  const [tempOpen, setTempOpen] = useState(false)
  if (form === null && loaded) {
    setForm({ ...emptyUser, ...loaded, ubigeo_id: null, password: undefined })
  }
  const set = <K extends keyof AdminUserInput>(k: K, v: AdminUserInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f))
  const locked = !me?.permissions?.is_admin && !!loaded?.roles.includes('Administrador') // solo otro Administrador lo cambia
  const editable = id === null ? can([UI.usuarios], 'add') : can([UI.usuarios], 'edit') && !locked

  const save = useMutation({
    mutationFn: () => api<ApiResponse<AdminUser>>(id === null ? '/admin/users' : `/admin/users/${id}`, { method: id === null ? 'POST' : 'PUT', body: form }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['admin'] })
      if (id === null) { toast.success('Usuario creado', 'Ahora asígnale una tienda y un rol'); onCreated(r.data.id) }
      else { toast.success('Usuario actualizado'); onClose() }
    },
  })
  const err = (f: string) => (save.error instanceof ApiError ? save.error.errors?.find((e) => e.field === f)?.message : undefined)
  const opt = (v: string) => (v.trim() ? v : null)

  return (
    <Modal wide="xl" open title={id === null ? 'Nuevo usuario' : (loaded?.fullname ?? 'Usuario')} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cerrar</Button>
        {editable && <Button type="submit" form="user-form" disabled={save.isPending || !form}>{id === null ? 'Crear usuario' : 'Guardar datos'}</Button>}</>}>
      {!form ? <p className="text-sm text-slate-500">Cargando…</p> : (
        <div className="space-y-6">
          {locked && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">Es un Administrador: solo otro Administrador puede cambiar sus datos, accesos o contraseña.</p>}
          <form id="user-form" className="grid grid-cols-1 gap-3 sm:grid-cols-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
            <div className="sm:col-span-3"><ErrorBox error={save.error} /></div>
            <fieldset disabled={!editable} className="contents">
              <Field label="Nombres *" error={err('firstname')}><Input required maxLength={32} value={form.firstname} onChange={(e) => set('firstname', e.target.value)} /></Field>
              <Field label="Apellido paterno *" error={err('lastpatname')}><Input required maxLength={32} value={form.lastpatname} onChange={(e) => set('lastpatname', e.target.value)} /></Field>
              <Field label="Apellido materno" error={err('lastmatname')}><Input maxLength={32} value={form.lastmatname} onChange={(e) => set('lastmatname', e.target.value)} /></Field>
              <Field label="Usuario (para iniciar sesión)" error={err('nickname')}><Input maxLength={64} autoComplete="off" value={form.nickname ?? ''} onChange={(e) => set('nickname', opt(e.target.value))} /></Field>
              <Field label="Email *" error={err('email')}><Input type="email" required maxLength={128} autoComplete="off" value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>
              <Field label="DNI" error={err('idn')}><Input inputMode="numeric" maxLength={8} pattern="[0-9]{8}" title="8 dígitos" value={form.idn ?? ''} onChange={(e) => set('idn', opt(e.target.value.replace(/\D/g, '')))} /></Field>
              <Field label="Celular" error={err('phone_mobile')}><Input maxLength={16} value={form.phone_mobile ?? ''} onChange={(e) => set('phone_mobile', opt(e.target.value))} /></Field>
              <Field label="Ciudad"><Input maxLength={32} value={form.city} onChange={(e) => set('city', e.target.value)} /></Field>
              <Field label="Dirección"><Input maxLength={256} value={form.address} onChange={(e) => set('address', e.target.value)} /></Field>
              <Field label={id === null ? 'Distrito (si lo dejas vacío, se usa el tuyo)' : 'Cambiar distrito (opcional)'} className="sm:col-span-2">
                <UbigeoPicker value={ubigeo} onChange={(u) => { setUbigeo(u); set('ubigeo_id', u?.id ?? null) }} />
              </Field>
              {id === null && (
                <Field label="Contraseña inicial * (mínimo 8 caracteres)" error={err('password')}>
                  <Input type="password" required minLength={MIN_PASSWORD} maxLength={64} autoComplete="new-password" value={form.password ?? ''} onChange={(e) => set('password', e.target.value)} />
                </Field>
              )}
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input type="checkbox" className="accent-brand-600" checked={form.active} disabled={id === me?.id}
                  onChange={(e) => set('active', e.target.checked)} />
                Activo (puede iniciar sesión){id === me?.id && <span className="text-xs text-slate-500"> — eres tú</span>}
              </label>
            </fieldset>
          </form>

          {id !== null && loaded && (
            <>
              <AccessEditor user={loaded} editable={editable} canGiveAdmin={!!me?.permissions?.is_admin} />
              {editable && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">Contraseña</div>
                    {loaded.temp_password ? (
                      <div className={`text-xs ${loaded.temp_password.expires < localNow() ? 'text-rose-700 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'}`}>
                        Tiene una contraseña provisional sin cambiar (la puso {loaded.temp_password.by} el {fmtDateTime(loaded.temp_password.at)};
                        {loaded.temp_password.expires < localNow() ? ' ya venció' : ` vale hasta el ${fmtDateTime(loaded.temp_password.expires)}`}).
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500">Si el usuario la olvidó, dale una provisional: al entrar con ella tendrá que crear la suya.</div>
                    )}
                  </div>
                  {id !== me?.id && (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" onClick={() => setTempOpen(true)}><KeyRound size={15} /> Contraseña provisional</Button>
                      <Button variant="secondary" type="button" onClick={() => setPwOpen(true)}>Cambiar contraseña</Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {pwOpen && id !== null && <PasswordDialog id={id} onClose={() => setPwOpen(false)} />}
      {tempOpen && id !== null && loaded && <TempPasswordDialog user={loaded} onClose={() => setTempOpen(false)} />}
    </Modal>
  )
}

function AccessEditor({ user, editable, canGiveAdmin }: { user: AdminUser; editable: boolean; canGiveAdmin: boolean }) {
  const qc = useQueryClient()
  const stores = useStores()
  const roles = useQuery({ queryKey: ['admin', 'roles'], queryFn: () => api<ApiList<Role>>('/admin/roles').then((r) => r.data) })
  const [rows, setRows] = useState<AccessRow[]>(user.access)
  const [lastUser, setLastUser] = useState(user)
  if (user !== lastUser) { setLastUser(user); setRows(user.access) }
  const dirty = JSON.stringify(rows.map(strip)) !== JSON.stringify(user.access.map(strip))

  const save = useMutation({
    mutationFn: () => api<ApiResponse<AdminUser>>(`/admin/users/${user.id}/access`, { method: 'PUT', body: rows.map(strip) }),
    onSuccess: (r) => {
      toast.success('Accesos guardados')
      qc.setQueryData(['admin', 'user', user.id], r.data)
      qc.invalidateQueries({ queryKey: ['admin', 'users'] })
      qc.invalidateQueries({ queryKey: ['admin', 'summary'] })
      qc.invalidateQueries({ queryKey: ['admin', 'roles'] })
    },
  })
  const update = (i: number, patch: Partial<AccessRow>) =>
    setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : patch.is_default ? { ...r, is_default: false } : r)))
  const firstStore = stores.data?.[0]?.id
  const defaultRole = roles.data?.find((r) => !r.is_admin)?.id

  return (
    <section>
      <div className="mb-2 flex items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Tiendas y rol</h3>
          <p className="text-xs text-slate-500">El usuario puede hacer lo que permitan sus roles activos. Sin ningún acceso, solo ve el inicio.</p>
        </div>
        {editable && (
          <Button variant="secondary" type="button" disabled={!firstStore || !defaultRole}
            onClick={() => setRows((rs) => [...rs, { store_id: firstStore!, profile_id: defaultRole!, is_default: rs.length === 0, active: true }])}>
            <Plus size={15} /> Agregar acceso
          </Button>
        )}
      </div>
      <ErrorBox error={save.error} />
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="rtable w-full text-sm">
          <thead className="bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Tienda</th><th className="px-3 py-2">Rol</th><th className="px-3 py-2">Predeterminada</th><th className="px-3 py-2">Activo</th><th className="w-10" /></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="px-3 py-1.5">
                  <Select disabled={!editable} value={r.store_id} onChange={(e) => update(i, { store_id: Number(e.target.value) })} aria-label="Tienda">
                    {!stores.data?.some((s) => s.id === r.store_id) && <option value={r.store_id}>{r.store ?? `Tienda #${r.store_id}`} (inactiva)</option>}
                    {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </td>
                <td className="rt-wide px-3 py-1.5">
                  <Select disabled={!editable} value={r.profile_id} onChange={(e) => update(i, { profile_id: Number(e.target.value) })} aria-label="Rol">
                    {roles.data?.map((x) => <option key={x.id} value={x.id} disabled={x.is_admin && !canGiveAdmin}>{x.name}</option>)}
                  </Select>
                </td>
                <td className="px-3 py-1.5">
                  <input type="radio" name="default-access" className="accent-brand-600" disabled={!editable} checked={r.is_default}
                    onChange={() => update(i, { is_default: true })} aria-label="Tienda predeterminada" />
                </td>
                <td className="px-3 py-1.5">
                  <input type="checkbox" className="accent-brand-600" disabled={!editable} checked={r.active}
                    onChange={(e) => update(i, { active: e.target.checked })} aria-label="Acceso activo" />
                </td>
                <td className="px-3 py-1.5 text-right">
                  {editable && (
                    <button type="button" className="rounded p-1 text-red-500 hover:bg-red-50" title="Quitar acceso"
                      onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}><Trash2 size={15} /></button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-sm text-amber-700">Sin accesos: este usuario no tiene rol.</td></tr>}
          </tbody>
        </table>
      </div>
      {editable && (
        <div className="mt-2 flex justify-end gap-2">
          {dirty && <Button variant="ghost" type="button" onClick={() => { setRows(user.access); save.reset() }}>Descartar</Button>}
          <Button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>Guardar accesos</Button>
        </div>
      )}
    </section>
  )
}

const strip = (r: AccessRow) => ({ store_id: r.store_id, profile_id: r.profile_id, is_default: r.is_default, active: r.active })

function PasswordDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const save = useMutation({
    mutationFn: () => api(`/admin/users/${id}/password`, { method: 'PUT', body: { password: pw } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'user', id] }); toast.success('Contraseña cambiada', 'Se cerraron sus sesiones abiertas'); onClose() },
  })
  const mismatch = pw2.length > 0 && pw !== pw2
  return (
    <Modal open title="Cambiar contraseña" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="pw-form" disabled={save.isPending || pw.length < MIN_PASSWORD || pw !== pw2}>Guardar</Button></>}>
      <form id="pw-form" className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
        <ErrorBox error={save.error} />
        <Field label="Nueva contraseña (mínimo 8 caracteres)">
          <Input type="password" autoComplete="new-password" minLength={MIN_PASSWORD} maxLength={64} required value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Field label="Repítela" error={mismatch ? 'No coincide' : undefined}>
          <Input type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}

/** Fecha y hora local en ISO (el servidor guarda la hora local, sin zona). */
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19)

/** Contraseña fácil de dictar: 4 letras y 4 números, sin letras que se confunden (l, o, i). */
function makeTempPassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyz'
  const r = crypto.getRandomValues(new Uint32Array(8))
  return Array.from(r, (n, i) => (i < 4 ? letters[n % letters.length] : String(n % 10))).join('')
}

function TempPasswordDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const qc = useQueryClient()
  const [pw, setPw] = useState(makeTempPassword)
  const set = useMutation({
    mutationFn: () => api<ApiResponse<{ temporary: boolean; expires: string | null }>>(`/admin/users/${user.id}/password`, {
      method: 'PUT', body: { password: pw, temporary: true },
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'user', user.id] }),
  })
  const done = set.isSuccess
  const copy = () => navigator.clipboard?.writeText(pw).then(() => toast.success('Copiada'), () => {})
  return (
    <Modal open title="Contraseña provisional" onClose={onClose}
      footer={done
        ? <Button onClick={onClose}>Listo</Button>
        : <><Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button disabled={set.isPending} onClick={() => set.mutate()}>{set.isPending ? 'Activando…' : 'Activar contraseña provisional'}</Button></>}>
      <ErrorBox error={set.error} />
      <p className="mb-3 text-sm">Para <b>{user.fullname}</b> (usuario <b>{user.nickname ?? user.email}</b>).</p>
      <div className="mb-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:bg-slate-500/10">
        <code className="flex-1 font-mono text-2xl font-bold tracking-[0.2em] select-all">{pw}</code>
        <button type="button" onClick={copy} title="Copiar" className="rounded p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-700"><Copy size={17} /></button>
        {!done && <button type="button" onClick={() => setPw(makeTempPassword())} title="Generar otra" className="rounded p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-700"><RefreshCw size={17} /></button>}
      </div>
      {done ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          Activada. Dásela en persona o por un mensaje privado: vale <b>48 horas</b>, su contraseña anterior ya no sirve y, al entrar, el sistema le pedirá crear la suya.
        </p>
      ) : (
        <p className="text-sm text-slate-600">
          Al activarla, su contraseña anterior deja de servir y se cierran sus sesiones abiertas. Con la provisional solo podrá crear su nueva contraseña; vale 48 horas.
        </p>
      )}
    </Modal>
  )
}
