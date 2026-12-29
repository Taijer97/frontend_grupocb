import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { useState } from 'react'
import Grid from '../../components/Grid'
import RegisterProgress from '../../components/RegisterProgress'
import { Button, ErrorBox, Field, Input, Modal, PageHeader } from '../../components/ui'
import { api } from '../../lib/api'
import { fmtDate, fmtDateTime, money } from '../../lib/format'
import { UI, useCan } from '../../lib/permissions'
import { useStamped } from '../../lib/registerProgress'
import { toast } from '../../lib/toast'
import { useGrid, type GridCol, type QuickFilter } from '../../lib/useGrid'
import type { ApiList, DeletedRecord, DeletionRequest, DeletionStatus } from '../../lib/types'

const TABS = [
  { key: 'pending', label: 'Por aprobar' }, { key: 'history', label: 'Historial de solicitudes' }, { key: 'deleted', label: 'Eliminados' },
] as const
type Tab = (typeof TABS)[number]['key']
const ENTITY_LABEL: Record<DeletionRequest['entity_type'], string> = { credit: 'Eliminar contrato', buy: 'Anular compra', ploan: 'Eliminar préstamo' }

/** Solicitudes de eliminación por aprobar, su historial y los registros ya eliminados. */
export default function AdminDeleted() {
  const [tab, setTab] = useState<Tab>('pending')
  const pending = useQuery({
    queryKey: ['admin', 'deletion-requests', 'PENDING', 1],
    queryFn: () => api<ApiList<DeletionRequest>>('/admin/deletion-requests', { query: { status: 'PENDING', take: 1 } }),
  })
  const count = pending.data?.total ?? 0

  return (
    <>
      <PageHeader title="Registros eliminados"
        subtitle="Las eliminaciones de contratos y anulaciones de compras se piden y aquí un administrador las aprueba o rechaza" />
      <div data-tour="elim-pestanas" className="mb-3 inline-flex flex-wrap rounded-lg border border-slate-200 bg-surface p-0.5 text-sm" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${tab === t.key ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {t.label}
            {t.key === 'pending' && count > 0 && (
              <span className={`rounded-full px-1.5 text-xs font-semibold ${tab === t.key ? 'bg-white/25' : 'bg-amber-100 text-amber-800'}`}>{count}</span>
            )}
          </button>
        ))}
      </div>
      {tab === 'pending' && <div data-tour="elim-lista"><Requests status="PENDING" /></div>}
      {tab === 'history' && <Requests status="DONE" />}
      {tab === 'deleted' && <Deleted />}
    </>
  )
}

const STATUS_BADGE: Record<DeletionStatus, [string, string]> = {
  PENDING: ['Pendiente', 'bg-amber-50 text-amber-700'],
  APPROVED: ['Aprobada', 'bg-red-50 text-red-700'],
  REJECTED: ['Rechazada', 'bg-slate-100 text-slate-700'],
}

const REQUEST_KINDS = [{ value: 'credit', label: 'Contratos' }, { value: 'ploan', label: 'Préstamos personales' }, { value: 'buy', label: 'Compras' }]

function Requests({ status }: { status: 'PENDING' | 'DONE' }) {
  const can = useCan()
  const canDecide = can([UI.eliminados], 'delete')
  const [deciding, setDeciding] = useState<{ req: DeletionRequest; action: 'approve' | 'reject' } | null>(null)
  const pendingTab = status === 'PENDING'
  const columns: GridCol<DeletionRequest>[] = [
    ...(pendingTab ? [] : [{
      key: 'state', label: 'Estado',
      cell: (r: DeletionRequest) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[r.status][1]}`}>{STATUS_BADGE[r.status][0]}</span>,
    }]),
    { key: 'kind', label: 'Solicitud', cell: (r) => <span className="whitespace-nowrap">{ENTITY_LABEL[r.entity_type]}</span> },
    { key: 'document', label: 'Documento', title: true, filter: { kind: 'text', param: 'document' }, cell: (r) => <div className="whitespace-nowrap"><div className="font-medium text-slate-800">{r.document}</div>{r.entity_date && <div className="text-xs text-slate-500">{fmtDate(r.entity_date)}</div>}</div> },
    { key: 'party', label: 'Socio / proveedor', filter: { kind: 'text', param: 'party' }, cell: (r) => r.party || '—' },
    { key: 'amount', label: 'Monto', align: 'right', filter: { kind: 'range', min: 'amount_min', max: 'amount_max' }, cell: (r) => <span className="whitespace-nowrap">{money(r.amount)}</span> },
    { key: 'requested', label: 'Pedida por', filter: { kind: 'text', param: 'requested_by', placeholder: 'Nombre…' }, cell: (r) => <><div>{r.requested_by_name || '—'}</div><div className="text-xs whitespace-nowrap text-slate-500">{fmtDateTime(r.requested_at)}</div></> },
    { key: 'reason', label: 'Motivo', filter: { kind: 'text', param: 'reason' }, cell: (r) => <span className="line-clamp-3 sm:max-w-40" title={r.reason}>{r.reason}</span> },
    ...(pendingTab ? [] : [{
      key: 'decided', label: 'Decisión', filter: { kind: 'dates' as const, from: 'decided_from', to: 'decided_to' },
      cell: (r: DeletionRequest) => (
        <div className="sm:max-w-40">
          <div>{r.decided_by_name || '—'}</div><div className="text-xs whitespace-nowrap text-slate-500">{fmtDateTime(r.decided_at)}</div>
          {r.decision_note && <div className="mt-0.5 line-clamp-2 text-slate-600" title={r.decision_note}>{r.decision_note}</div>}
        </div>
      ),
    }]),
    ...(pendingTab && canDecide ? [{
      key: 'actions', label: '', action: true as const,
      cell: (r: DeletionRequest) => (
        <div className="flex justify-end gap-1.5">
          <Button variant="secondary" onClick={() => setDeciding({ req: r, action: 'reject' })}><X size={15} /> Rechazar</Button>
          <Button variant="danger" onClick={() => setDeciding({ req: r, action: 'approve' })}><Check size={15} /> Aprobar</Button>
        </div>
      ),
    }] : []),
  ]
  const g = useGrid<DeletionRequest>({
    id: pendingTab ? 'deletion-pending' : 'deletion-history', queryKey: ['admin', 'deletion-requests', 'list'], path: '/admin/deletion-requests', columns, extra: { status },
    quick: [
      { key: 'type', label: 'Tipo', filter: { kind: 'list', param: 'kind', options: REQUEST_KINDS, all: 'Todos los tipos' } },
    ],
  })

  return (
    <>
      {pendingTab && !canDecide && <p className="mb-2 text-sm text-slate-500">Tu rol puede ver las solicitudes, pero no aprobarlas.</p>}
      <Grid g={g} label={pendingTab ? 'Solicitudes por aprobar' : 'Historial de solicitudes'} noun={['solicitud', 'solicitudes']} placeholder="Documento, socio, proveedor o motivo"
        empty={pendingTab ? 'No hay solicitudes por aprobar.' : 'Todavía no se ha aprobado ni rechazado ninguna solicitud.'} />
      {deciding && <DecisionDialog {...deciding} onClose={() => setDeciding(null)} />}
    </>
  )
}

function DecisionDialog({ req, action, onClose }: { req: DeletionRequest; action: 'approve' | 'reject'; onClose: () => void }) {
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const approve = action === 'approve'
  const isCredit = req.entity_type === 'credit'
  const isLoan = req.entity_type === 'ploan'
  const send = () => api(`/admin/deletion-requests/${req.id}/${action}`, { method: 'POST', body: { note: note.trim() || null } })
  const refresh = () => {
    for (const k of ['admin', 'credits', 'credit', 'sales', 'stock', 'units', 'refinanceable', 'buys', 'buy', 'ploans']) qc.invalidateQueries({ queryKey: [k] })
  }
  // Aprobar muestra la animación en lugar de la ventana; rechazar no cambia nada del registro y solo avisa
  const accept = useStamped(send, refresh, onClose)
  const refuse = useMutation({
    mutationFn: send,
    onSuccess: () => { toast.success('Solicitud rechazada', `${req.document} queda como estaba`); refresh(); onClose() },
  })
  if (accept.showing) {
    return <RegisterProgress done={accept.done} what={isLoan ? 'eliminar préstamo' : isCredit ? 'eliminar contrato' : 'anular compra'}
      code={req.document} customer={req.party || '—'} details={[money(req.amount), `pedida por ${req.requested_by_name || '—'}`]}
      saving={isLoan ? 'Retirando el préstamo y su cronograma' : isCredit ? 'Devolviendo los productos al stock' : 'Descontando el stock ingresado'}
      opening={isLoan ? 'Ya no figura en préstamos ni en Procesar pagos' : 'El stock fue actualizado'} />
  }
  const ok = approve || note.trim().length >= 3
  return (
    <Modal open title={`${approve ? 'Aprobar' : 'Rechazar'} solicitud · ${req.document}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button variant={approve ? 'danger' : 'primary'} disabled={!ok || refuse.isPending} onClick={() => (approve ? accept.run() : refuse.mutate())}>
          {approve ? (isCredit || isLoan ? 'Aprobar y eliminar' : 'Aprobar y anular') : 'Rechazar solicitud'}
        </Button></>}>
      <div className="space-y-3 text-sm">
        <ErrorBox error={accept.error ?? refuse.error} />
        <p><strong>{req.party || '—'}</strong> · {money(req.amount)} · pedida por {req.requested_by_name || '—'}: «{req.reason}»</p>
        {approve ? (
          isLoan ? (
            <ul className="list-disc space-y-1 pl-5 text-slate-600">
              <li>El préstamo y su cronograma dejan de figurar en la bandeja, en la deuda del socio y en Procesar pagos.</li>
              <li>Queda el registro de quién lo pidió, quién lo aprobó y el motivo.</li>
              <li>No se puede deshacer. Si mientras tanto se registró un pago, no se eliminará.</li>
            </ul>
          ) : isCredit ? (
            <ul className="list-disc space-y-1 pl-5 text-slate-600">
              <li>Los productos vuelven al stock de la tienda y los equipos con serie quedan disponibles.</li>
              <li>Los créditos que refinanciaba vuelven a quedar abiertos y se anula la cuota inicial.</li>
              <li>El número del contrato queda libre para registrarlo de nuevo.</li>
              <li>No se puede deshacer. Si mientras tanto se registró un pago, no se eliminará.</li>
            </ul>
          ) : (
            <p className="text-slate-600">Se registrará la compra de anulación, se descontará el stock ingresado y las series quedarán
              liberadas. No se puede deshacer.</p>
          )
        ) : <p className="text-slate-600">{req.document} queda como estaba. Quien la pidió verá el motivo en el historial.</p>}
        <Field label={approve ? 'Comentario (opcional)' : 'Motivo del rechazo *'}>
          <Input autoFocus maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

const KIND_LABEL: Record<DeletedRecord['kind'], string> = { credit: 'Crédito', sale: 'Venta', buy: 'Compra' }
const DELETED_COLUMNS: GridCol<DeletedRecord>[] = [
  { key: 'kind', label: 'Tipo', cell: (r) => KIND_LABEL[r.kind] },
  { key: 'document', label: 'Documento', title: true, cell: (r) => <span className="font-medium whitespace-nowrap text-slate-800">{r.document}</span> },
  { key: 'date', label: 'Fecha', filter: { kind: 'dates', from: 'date_from', to: 'date_to' }, cell: (r) => <span className="whitespace-nowrap tabular-nums">{fmtDate(r.date)}</span> },
  { key: 'party', label: 'Cliente / proveedor', filter: { kind: 'text', param: 'party' }, cell: (r) => r.party || '—' },
  { key: 'amount', label: 'Monto', align: 'right', filter: { kind: 'range', min: 'amount_min', max: 'amount_max' }, cell: (r) => <span className="whitespace-nowrap">{money(r.amount)}</span> },
  { key: 'by', label: 'Eliminado por', filter: { kind: 'text', param: 'by', placeholder: 'Nombre…' }, cell: (r) => r.by || '—' },
  { key: 'at', label: 'Cuándo', filter: { kind: 'dates', from: 'at_from', to: 'at_to' }, cell: (r) => <span className="whitespace-nowrap tabular-nums">{fmtDateTime(r.at)}</span> },
  { key: 'reason', label: 'Motivo / nota', sort: false, cell: (r) => <span className="line-clamp-2 sm:max-w-72" title={r.reason ?? ''}>{r.reason || '—'}</span> },
]
const DELETED_QUICK: QuickFilter[] = [
  { key: 'type', label: 'Tipo', filter: { kind: 'list', param: 'kind', options: [{ value: 'credit', label: 'Créditos' }, { value: 'sale', label: 'Ventas' }, { value: 'buy', label: 'Compras' }], all: 'Todos los tipos' } },
]

/** Créditos y ventas eliminados y compras anuladas (incluye los del sistema anterior). */
function Deleted() {
  const g = useGrid<DeletedRecord>({ id: 'deleted', queryKey: ['admin', 'deleted'], path: '/admin/deleted', columns: DELETED_COLUMNS, quick: DELETED_QUICK, sort: '-at', period: 'at' })
  return <Grid g={g} label="Registros eliminados" noun={['registro', 'registros']} placeholder="Documento, cliente, proveedor o motivo" rowKey={(r) => `${r.kind}-${r.id}`} empty="No hay registros eliminados." />
}
