import { Construction } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { itemFor, MENU } from '../lib/menu'

/** Aviso a quien entra a un apartado que está en desarrollo (Desarrollador › Estado de apartados). */
export function InDevelopment({ path, note }: { path: string; note?: string }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-xl border border-slate-200 bg-surface p-8 text-center shadow-card">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-amber-50 text-amber-600"><Construction size={22} /></span>
      <h1 className="mt-4 text-lg font-semibold text-slate-900">«{itemFor(path)?.label}» está en desarrollo</h1>
      <p className="mt-1 text-sm text-slate-500">{note || 'Estamos trabajando en este apartado. Pronto estará disponible.'}</p>
      <Link to="/" className="mt-5 inline-block text-sm font-medium text-brand-700 hover:underline">Volver al inicio</Link>
    </div>
  )
}

export default function ComingSoon() {
  const { pathname } = useLocation()
  const item = MENU.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label }))).find((i) => i.path === pathname)
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center text-slate-500">
      <Construction size={40} className="mb-3 text-amber-500" />
      <h1 className="text-lg font-semibold text-slate-700">{item ? `${item.group} › ${item.label}` : 'Página no encontrada'}</h1>
      <p className="mt-1 text-sm">{item ? 'Este módulo todavía no se migró al sistema nuevo.' : 'La dirección no existe.'}</p>
    </div>
  )
}
