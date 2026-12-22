import CountUp from '../../components/CountUp'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, FileWarning, Handshake, KeyRound, ShieldCheck, Trash2, UserX, Users, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ErrorBox, PageHeader } from '../../components/ui'
import { api } from '../../lib/api'
import { UI, useCan } from '../../lib/permissions'
import type { AdminSummary, ApiResponse } from '../../lib/types'

/** Resumen de Administración: usuarios, roles, convenios y registros eliminados. */
export default function AdminHome() {
  const can = useCan()
  const summary = useQuery({
    queryKey: ['admin', 'summary'],
    queryFn: () => api<ApiResponse<AdminSummary>>('/admin/summary').then((r) => r.data),
  })
  const s = summary.data
  const maxRole = Math.max(1, ...(s?.roles.map((r) => r.count) ?? [1]))

  const tiles: { label: string; value: number | undefined; hint: string; icon: LucideIcon; to: string; ui: number; warn?: boolean }[] = [
    { label: 'Usuarios activos', value: s?.users_active, hint: `de ${s?.users_total ?? '…'} registrados`, icon: Users, to: '/admin/usuarios', ui: UI.usuarios },
    { label: 'Activos sin rol', value: s?.users_without_role, hint: 'Solo ven el inicio', icon: UserX, to: '/admin/usuarios?sin-rol=1', ui: UI.usuarios, warn: true },
    { label: 'Convenios activos', value: s?.agreements_active, hint: s?.agreements_incomplete ? `${s.agreements_incomplete} sin códigos de descuento` : 'Todos con códigos', icon: Handshake, to: '/admin/convenios', ui: UI.convenios, warn: !!s?.agreements_incomplete },
    { label: 'Registros eliminados', value: s ? s.deleted_credits + s.deleted_sales + s.reversed_buys : undefined, hint: s?.pending_deletions ? `${s.pending_deletions} solicitud(es) por aprobar` : 'Créditos, ventas y compras anuladas', icon: Trash2, to: '/admin/eliminados', ui: UI.eliminados },
  ]
  const links: { label: string; hint: string; icon: LucideIcon; to: string; ui: number }[] = [
    { label: 'Usuarios', hint: 'Datos, contraseña, tiendas y rol de cada usuario', icon: Users, to: '/admin/usuarios', ui: UI.usuarios },
    { label: 'Roles', hint: 'Crear, copiar, renombrar o eliminar roles', icon: ShieldCheck, to: '/admin/roles', ui: UI.roles },
    { label: 'Permisos', hint: 'Qué puede ver, agregar, editar o eliminar cada rol', icon: KeyRound, to: '/admin/permisos', ui: UI.permisos },
    { label: 'Convenios', hint: 'UGEL y demás convenios de descuento por planilla', icon: Handshake, to: '/admin/convenios', ui: UI.convenios },
    { label: 'Registros eliminados', hint: 'Quién anuló qué y cuándo', icon: FileWarning, to: '/admin/eliminados', ui: UI.eliminados },
  ]

  return (
    <>
      <PageHeader title="Administración" subtitle="Usuarios, roles y permisos del sistema" />
      <ErrorBox error={summary.error} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {tiles.filter((t) => can([t.ui])).map(({ label, value, hint, icon: Icon, to, warn }) => (
          <Link key={label} to={to} className="group rounded-xl border border-slate-200 bg-surface p-4 shadow-card transition hover:border-brand-500">
            <div className="flex items-start justify-between">
              <span className={`grid size-9 place-items-center rounded-md ${warn && value ? 'bg-amber-50 text-amber-600' : 'bg-brand-50 text-brand-600'}`}>
                <Icon size={18} />
              </span>
              <ArrowRight size={16} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
            </div>
            <div className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">
              {value === undefined ? <span className="inline-block h-8 w-14 animate-pulse rounded bg-slate-200 align-middle" /> : <CountUp text={value.toLocaleString('es-PE')} />}
            </div>
            <div className="text-sm font-medium text-slate-700">{label}</div>
            <div className="text-xs text-slate-500">{hint}</div>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-surface shadow-card">
          <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">Usuarios activos por rol</h2>
          <ul className="space-y-3 p-4">
            {s?.roles.map((r) => (
              <li key={r.id ?? r.name}>
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  {can([UI.usuarios]) && r.id
                    ? <Link to={`/admin/usuarios?rol=${r.id}`} className="font-medium text-slate-800 hover:text-brand-700 hover:underline">{r.name}</Link>
                    : <span className="font-medium text-slate-800">{r.name}</span>}
                  <span className="tabular-nums text-slate-600">{r.count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100" title={`${r.name}: ${r.count} usuario(s)`}>
                  <div className="h-2 rounded-full bg-brand-600" style={{ width: `${(r.count / maxRole) * 100}%` }} />
                </div>
              </li>
            ))}
            {!s && <li className="h-24 animate-pulse rounded bg-slate-100" />}
          </ul>
          <p className="px-4 pb-4 text-xs text-slate-500">Un usuario con varios roles cuenta en cada uno.</p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-surface shadow-card">
          <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">Secciones</h2>
          <ul className="divide-y divide-slate-100">
            {links.filter((l) => can([l.ui])).map(({ label, hint, icon: Icon, to }) => (
              <li key={to}>
                <Link to={to} className="group flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                  <Icon size={17} className="text-brand-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-800">{label}</span>
                    <span className="block truncate text-xs text-slate-500">{hint}</span>
                  </span>
                  <ArrowRight size={14} className="text-slate-300 group-hover:text-brand-600" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
