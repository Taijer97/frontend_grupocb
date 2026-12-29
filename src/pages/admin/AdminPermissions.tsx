import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, ErrorBox, Field, PageHeader, Select } from '../../components/ui'
import { useTabDirty } from '../../lib/tabs'
import { api } from '../../lib/api'
import { UI, useCan } from '../../lib/permissions'
import { toast } from '../../lib/toast'
import type { ApiList, PermAction, PermRow, Screen } from '../../lib/types'
import { useRoles } from './AdminUsers'

const ACTIONS: { key: PermAction; label: string }[] = [
  { key: 'view', label: 'Ver' }, { key: 'add', label: 'Agregar' }, { key: 'edit', label: 'Editar' }, { key: 'delete', label: 'Eliminar' },
]
type Matrix = Record<number, PermRow>

/** Matriz de permisos de un rol: pantallas agrupadas por módulo × ver / agregar / editar / eliminar. */
export default function AdminPermissions() {
  const qc = useQueryClient()
  const can = useCan()
  const roles = useRoles()
  const [params, setParams] = useSearchParams()
  const roleId = Number(params.get('rol')) || roles.data?.find((r) => !r.is_admin)?.id || 0
  const role = roles.data?.find((r) => r.id === roleId)
  const editable = can([UI.permisos], 'edit') && !!role && !role.is_admin

  const screens = useQuery({ queryKey: ['admin', 'screens'], queryFn: () => api<ApiList<Screen>>('/admin/screens').then((r) => r.data) })
  const perms = useQuery({
    queryKey: ['admin', 'permissions', roleId],
    queryFn: () => api<ApiList<PermRow>>(`/admin/roles/${roleId}/permissions`).then((r) => r.data),
    enabled: roleId > 0,
  })
  const loaded = useMemo<Matrix>(() => Object.fromEntries((perms.data ?? []).map((p) => [p.ui_id, p])), [perms.data])
  const [draft, setDraft] = useState<{ role: number; m: Matrix } | null>(null)
  const matrix = draft?.role === roleId ? draft.m : loaded
  const dirty = draft?.role === roleId && JSON.stringify(norm(draft.m)) !== JSON.stringify(norm(loaded))
  useTabDirty(dirty)

  // Módulos (hijos de la raíz) con sus pantallas; los grupos intermedios también son pantallas con permiso
  const tree = useMemo(() => {
    const all = screens.data ?? []
    const root = all.find((s) => all.every((o) => o.id !== s.parent_id))?.parent_id
    const kids = (pid: number | null) => all.filter((s) => s.parent_id === pid).sort((a, b) => a.position - b.position)
    const flat = (pid: number, depth: number): { s: Screen; depth: number }[] =>
      kids(pid).flatMap((s) => [{ s, depth }, ...flat(s.id, depth + 1)])
    return kids(root ?? null).map((m) => ({ module: m, items: flat(m.id, 0) }))
  }, [screens.data])

  const get = (id: number): PermRow => matrix[id] ?? { ui_id: id, view: false, add: false, edit: false, delete: false }
  const change = (ids: number[], action: PermAction, value: boolean) => {
    const m = { ...matrix }
    for (const id of ids) {
      const r = { ...get(id), [action]: value }
      if (action !== 'view' && value) r.view = true // para agregar/editar/eliminar hay que poder ver
      if (action === 'view' && !value) { r.add = false; r.edit = false; r.delete = false }
      m[id] = r
    }
    setDraft({ role: roleId, m })
  }

  const save = useMutation({
    mutationFn: () => api<ApiList<PermRow>>(`/admin/roles/${roleId}/permissions`, { method: 'PUT', body: Object.values(matrix) }),
    onSuccess: (r) => {
      toast.success('Permisos guardados', 'Se aplican al momento a los usuarios con este rol')
      qc.setQueryData(['admin', 'permissions', roleId], r.data)
      setDraft(null)
    },
  })

  return (
    <>
      <PageHeader title="Permisos" subtitle="Qué puede hacer cada rol en cada pantalla"
        actions={editable && (
          <div className="flex gap-2">
            {dirty && <Button variant="ghost" onClick={() => setDraft(null)}>Descartar</Button>}
            <Button disabled={!dirty || save.isPending} onClick={() => save.mutate()}>Guardar permisos</Button>
          </div>
        )} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div data-tour="permisos-rol"><Field label="Rol" className="w-64">
          <Select value={roleId || ''} onChange={(e) => {
            if (dirty && !confirm('Hay cambios sin guardar. ¿Descartarlos?')) return
            setDraft(null)
            setParams({ rol: e.target.value }, { replace: true })
          }}>
            {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field></div>
        {role?.is_admin && (
          <p className="flex items-center gap-1.5 pb-2 text-sm text-slate-600">
            <ShieldCheck size={16} className="text-brand-600" /> {role.name === 'Desarrollador' ? 'Tiene todos los permisos y es el único con el apartado Desarrollador.' : 'Tiene todos los permisos, salvo el apartado Desarrollador.'}
          </p>
        )}
        {!role?.is_admin && !can([UI.permisos], 'edit') && <p className="pb-2 text-sm text-slate-500">Solo lectura: tu rol no puede editar permisos.</p>}
      </div>
      <ErrorBox error={roles.error ?? screens.error ?? perms.error ?? save.error} />

      <div data-tour="permisos-tabla" className="space-y-4">
        {tree.map(({ module, items }) => {
          const ids = [...(module.own_row ? [module.id] : []), ...items.map((i) => i.s.id)]
          if (ids.length === 0) return null
          return (
            <section key={module.id} className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left">
                  <tr>
                    <th className="px-3 py-2 font-semibold">{module.name}</th>
                    {ACTIONS.map((a) => {
                      const all = ids.every((id) => get(id)[a.key])
                      return (
                        <th key={a.key} className="w-24 px-2 py-2 text-center text-[0.6875rem] font-semibold tracking-wide max-sm:w-[3.6rem] max-sm:px-0.5 max-sm:text-[0.59375rem] max-sm:tracking-normal text-slate-500 uppercase">
                          <label className="flex cursor-pointer flex-col items-center gap-1" title={`${a.label}: todo el módulo`}>
                            {a.label}
                            <input type="checkbox" className="accent-brand-600" disabled={!editable} checked={all}
                              onChange={(e) => change(ids, a.key, e.target.checked)} aria-label={`${a.label} en todo ${module.name}`} />
                          </label>
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  {/* Solo los módulos que se controlan enteros; en los demás el permiso del módulo no hace nada */}
                  {module.own_row && <PermLine screen={module} depth={1} note={module.own_row} row={get(module.id)} editable={editable} onChange={(a, v) => change([module.id], a, v)} />}
                  {items.map(({ s, depth }) => (
                    <PermLine key={s.id} screen={s} depth={depth + 1} row={get(s.id)} editable={editable} onChange={(a, v) => change([s.id], a, v)} />
                  ))}
                </tbody>
              </table>
            </section>
          )
        })}
        {(screens.isPending || perms.isPending) && <div className="h-40 animate-pulse rounded-xl bg-slate-100" />}
      </div>
    </>
  )
}

function PermLine({ screen, depth, row, editable, onChange, note }: {
  screen: Screen; depth: number; row: PermRow; editable: boolean; note?: string; onChange: (a: PermAction, v: boolean) => void
}) {
  return (
    <tr className="border-t border-slate-100 hover:bg-slate-50">
      <td className="px-3 py-1.5 max-sm:py-2.5 max-sm:pr-1" style={{ paddingLeft: 12 + depth * 12 }}>
        {note ?? screen.name}
      </td>
      {ACTIONS.map((a) => (
        <td key={a.key} className="px-2 py-1.5 text-center max-sm:px-0.5">
          <input type="checkbox" className="accent-brand-600" disabled={!editable} checked={row[a.key]}
            onChange={(e) => onChange(a.key, e.target.checked)} aria-label={`${a.label} en ${note ?? screen.name}`} />
        </td>
      ))}
    </tr>
  )
}

const norm = (m: Matrix) =>
  Object.values(m).filter((r) => r.view || r.add || r.edit || r.delete).map((r) => [r.ui_id, r.view, r.add, r.edit, r.delete]).sort((a, b) => Number(a[0]) - Number(b[0]))
