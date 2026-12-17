import { Construction } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { MENU } from '../lib/menu'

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
