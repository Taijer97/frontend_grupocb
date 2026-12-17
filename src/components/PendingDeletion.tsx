import { Clock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fmtDateTime } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import type { DeletionPending } from '../lib/types'

/** Aviso en el detalle de un contrato o compra con una solicitud de eliminación por aprobar. */
export default function PendingDeletion({ p, what }: { p: DeletionPending; what: string }) {
  const can = useCan()
  return (
    <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
      <Clock size={16} className="mt-0.5 shrink-0" />
      <div>
        <p className="font-medium">{what} pendiente de aprobación</p>
        <p>Pedida por {p.requested_by_name ?? '—'} el {fmtDateTime(p.requested_at)}: «{p.reason}»</p>
        {can([UI.eliminados], 'view') && (
          <Link to="/admin/eliminados" className="text-amber-800 underline">Revisar en Registros eliminados</Link>
        )}
      </div>
    </div>
  )
}
