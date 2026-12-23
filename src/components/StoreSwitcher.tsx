import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Store } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { toast } from '../lib/toast'

interface StoreScope { stores: { id: number; name: string; is_default: boolean }[]; active: number | null; can_all: boolean }

/**
 * Tienda con la que trabaja el usuario: solo ve stock, ventas y créditos de ella.
 * Elige entre sus tiendas asignadas; Administrador y Adm. General también pueden ver «Todas las tiendas».
 */
export default function StoreSwitcher() {
  const qc = useQueryClient()
  const { user } = useAuth()
  const key = ['auth-store', user?.id]
  const q = useQuery({ queryKey: key, queryFn: () => api<{ data: StoreScope }>('/auth/store').then((r) => r.data), staleTime: Infinity })
  const set = useMutation({
    mutationFn: (store_id: number | null) => api<{ data: StoreScope }>('/auth/store', { method: 'PUT', body: { store_id } }).then((r) => r.data),
    onSuccess: (data) => {
      qc.setQueryData(key, data)
      qc.invalidateQueries({ predicate: (x) => x.queryKey[0] !== 'auth-store' })  // todo se vuelve a pedir con la nueva tienda
      const name = data.active === null ? 'Todas las tiendas' : data.stores.find((s) => s.id === data.active)?.name
      toast.success('Tienda cambiada', name)
    },
  })
  const d = q.data
  if (!d) return null
  const label = d.active === null ? 'Todas las tiendas' : d.stores.find((s) => s.id === d.active)?.name ?? 'Sin tienda'
  const choices = d.stores.length + (d.can_all ? 1 : 0)

  if (choices <= 1) {
    return (
      <span data-tour="store" className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 md:flex" title="Tu tienda designada">
        <Store size={14} className="text-brand-600" /> {label}
      </span>
    )
  }
  return (
    <label data-tour="store" className="relative flex min-w-0 items-center" title="Tienda con la que trabajas: solo ves su stock y sus ventas (los créditos se ven de todas las sedes)">
      <Store size={14} className="pointer-events-none absolute left-2.5 text-brand-600" />
      <select value={d.active ?? ''} disabled={set.isPending} aria-label="Tienda"
        onChange={(e) => set.mutate(e.target.value === '' ? null : Number(e.target.value))}
        className="h-9 w-full max-w-44 min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-slate-200 bg-surface pr-3 pl-7 text-xs font-medium text-slate-700 hover:border-slate-300 lg:max-w-60">
        {d.can_all && <option value="">Todas las tiendas</option>}
        {d.stores.map((s) => <option key={s.id} value={s.id}>{s.name}{s.is_default ? ' (principal)' : ''}</option>)}
      </select>
    </label>
  )
}
