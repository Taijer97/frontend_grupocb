import { useMutation, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button, ConfirmDialog, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Select } from '../../components/ui'
import { api } from '../../lib/api'
import { UI, useCan } from '../../lib/permissions'
import { toast } from '../../lib/toast'
import type { Role } from '../../lib/types'
import { useRoles } from './AdminUsers'

export default function AdminRoles() {
  const qc = useQueryClient()
  const can = useCan()
  const roles = useRoles()
  const [editing, setEditing] = useState<Role | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Role | null>(null)
  const del = useMutation({
    mutationFn: (id: number) => api(`/admin/roles/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Rol eliminado'); setDeleting(null); qc.invalidateQueries({ queryKey: ['admin'] }) },
  })

  return (
    <>
      <PageHeader title="Roles" subtitle="Cada usuario recibe uno o más roles; los permisos se dan por rol"
        actions={can([UI.roles], 'add') && <Button onClick={() => setEditing('new')}><Plus size={16} /> Nuevo rol</Button>} />
      <ErrorBox error={roles.error ?? del.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Rol</th><th className="px-3 py-2 text-right">Usuarios activos</th><th className="w-48" /></tr>
          </thead>
          <tbody>
            {roles.data?.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2 font-medium">
                    {r.is_admin && <ShieldCheck size={15} className="text-brand-600" />} {r.name}
                  </div>
                  {r.is_admin && <div className="text-xs text-slate-500">{r.name === 'Desarrollador' ? 'Puede todo, siempre.' : 'Puede todo, salvo el apartado Desarrollador.'} No se puede renombrar ni eliminar.</div>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {can([UI.usuarios]) ? <Link className="hover:underline" to={`/admin/usuarios?rol=${r.id}`}>{r.users}</Link> : r.users}
                </td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    {can([UI.permisos, UI.roles]) && (
                      <Link to={`/admin/permisos?rol=${r.id}`} className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
                        <KeyRound size={14} /> Permisos
                      </Link>
                    )}
                    {!r.is_admin && can([UI.roles], 'edit') && (
                      <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => setEditing(r)} title="Renombrar"><Pencil size={15} /></button>
                    )}
                    {!r.is_admin && can([UI.roles], 'delete') && (
                      <button className="rounded p-1 text-red-500 hover:bg-red-50" onClick={() => setDeleting(r)} title="Eliminar"><Trash2 size={15} /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {roles.data?.length === 0 && <EmptyRow cols={3}>No hay roles.</EmptyRow>}
          </tbody>
        </table>
      </div>
      {editing && <RoleForm role={editing === 'new' ? null : editing} roles={roles.data ?? []} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={deleting !== null}
        message={deleting?.users ? `«${deleting.name}» está asignado a ${deleting.users} usuario(s): quítaselo antes de eliminarlo.` : `¿Eliminar el rol «${deleting?.name}» y sus permisos?`}
        onCancel={() => { setDeleting(null); del.reset() }} onConfirm={() => deleting && del.mutate(deleting.id)} busy={del.isPending} />
    </>
  )
}

function RoleForm({ role, roles, onClose }: { role: Role | null; roles: Role[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState(role?.name ?? '')
  const [copyFrom, setCopyFrom] = useState('')
  const save = useMutation({
    mutationFn: () => api(role ? `/admin/roles/${role.id}` : '/admin/roles', {
      method: role ? 'PUT' : 'POST', body: { name }, query: role ? {} : { copy_from: copyFrom || undefined },
    }),
    onSuccess: () => { toast.success(role ? 'Rol renombrado' : 'Rol creado'); qc.invalidateQueries({ queryKey: ['admin'] }); onClose() },
  })
  return (
    <Modal open title={role ? 'Renombrar rol' : 'Nuevo rol'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="role-form" disabled={save.isPending || name.trim().length < 2}>Guardar</Button></>}>
      <form id="role-form" className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate() }}>
        <ErrorBox error={save.error} />
        <Field label="Nombre del rol *"><Input autoFocus required minLength={2} maxLength={64} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej.: Cajero" /></Field>
        {!role && (
          <Field label="Copiar permisos de">
            <Select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
              <option value="">— Empezar sin permisos —</option>
              {roles.filter((r) => !r.is_admin).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
        )}
      </form>
    </Modal>
  )
}
