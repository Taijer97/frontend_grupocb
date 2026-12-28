import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { useState } from 'react'
import RegisterProgress from '../../components/RegisterProgress'
import { Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Pager } from '../../components/ui'
import { api } from '../../lib/api'
import { fmtDate, fmtDateTime, money } from '../../lib/format'
import { UI, useCan } from '../../lib/permissions'
import { useStamped } from '../../lib/registerProgress'
import { toast } from '../../lib/toast'
import type { ApiList, DeletedRecord, DeletionRequest, DeletionStatus } from '../../lib/types'

const PAGE_SIZE = 50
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
    queryFn: () => api<ApiList<DeletionRequest>>('/admin/deletion-requests', { query: { status: 'PENDING', take: PAGE_SIZE } }),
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

function Requests({ status }: { status: 'PENDING' | 'DONE' }) {
  const can = useCan()
  const canDecide = can([UI.eliminados], 'delete')
  const [kind, setKind] = useState<'all' | 'credit' | 'buy' | 'ploan'>('all')
  const [page, setPage] = useState(1)
  const [deciding, setDeciding] = useState<{ req: DeletionRequest; action: 'approve' | 'reject' } | null>(null)
  const list = useQuery({
    queryKey: ['admin', 'deletion-requests', status, kind, page],
    queryFn: () => api<ApiList<DeletionRequest>>('/admin/deletion-requests',
      { query: { status, kind, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE } }),
    placeholderData: keepPreviousData,
  })
  const pendingTab = status === 'PENDING'
  const cols = pendingTab ? (canDecide ? 7 : 6) : 8

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="req-kind" className="text-slate-500">Mostrar</label>
        <select id="req-kind" value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setPage(1) }}
          className="rounded-md border border-slate-300 bg-surface px-2 py-1 max-sm:h-10">
          <option value="all">Todos</option><option value="credit">Contratos</option><option value="ploan">Préstamos personales</option><option value="buy">Compras</option>
        </select>
        {pendingTab && !canDecide && <span className="text-slate-500">Tu rol puede ver las solicitudes, pero no aprobarlas.</span>}
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              {!pendingTab && <th className="px-3 py-2">Estado</th>}
              <th className="px-3 py-2">Solicitud</th><th className="px-3 py-2">Documento</th>
              <th className="px-3 py-2">Socio / proveedor</th><th className="px-3 py-2 text-right">Monto</th>
              <th className="px-3 py-2">Pedida por</th><th className="px-3 py-2">Motivo</th>
              {!pendingTab && <th className="px-3 py-2">Decisión</th>}
              {pendingTab && canDecide && <th className="px-3 py-2 text-right">Acción</th>}
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((r) => (
              <tr key={r.id} className="border-t border-slate-100 align-top hover:bg-slate-50">
                {!pendingTab && (
                  <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[r.status][1]}`}>{STATUS_BADGE[r.status][0]}</span></td>
                )}
                <td className="px-3 py-2 whitespace-nowrap">{ENTITY_LABEL[r.entity_type]}</td>
                <td className="px-3 py-2 whitespace-nowrap"><div className="font-medium">{r.document}</div>
                  {r.entity_date && <div className="text-xs text-slate-500">{fmtDate(r.entity_date)}</div>}</td>
                <td className="px-3 py-2">{r.party || '—'}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{money(r.amount)}</td>
                <td className="px-3 py-2"><div>{r.requested_by_name || '—'}</div><div className="text-xs whitespace-nowrap text-slate-500">{fmtDateTime(r.requested_at)}</div></td>
                <td className="max-w-72 px-3 py-2 text-slate-600"><span className="line-clamp-3" title={r.reason}>{r.reason}</span></td>
                {!pendingTab && (
                  <td className="max-w-72 px-3 py-2">
                    <div>{r.decided_by_name || '—'}</div><div className="text-xs whitespace-nowrap text-slate-500">{fmtDateTime(r.decided_at)}</div>
                    {r.decision_note && <div className="mt-0.5 line-clamp-2 text-slate-600" title={r.decision_note}>{r.decision_note}</div>}
                  </td>
                )}
                {pendingTab && canDecide && (
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1.5">
                      <Button variant="secondary" onClick={() => setDeciding({ req: r, action: 'reject' })}><X size={15} /> Rechazar</Button>
                      <Button variant="danger" onClick={() => setDeciding({ req: r, action: 'approve' })}><Check size={15} /> Aprobar</Button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {list.data?.data.length === 0 && (
              <EmptyRow cols={cols}>{pendingTab ? 'No hay solicitudes por aprobar.' : 'Todavía no se ha aprobado ni rechazado ninguna solicitud.'}</EmptyRow>
            )}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['solicitud', 'solicitudes']} />
      </div>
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

const KINDS = [
  { key: 'all', label: 'Todos' }, { key: 'credit', label: 'Créditos' }, { key: 'sale', label: 'Ventas' }, { key: 'buy', label: 'Compras' },
] as const
const KIND_LABEL: Record<DeletedRecord['kind'], string> = { credit: 'Crédito', sale: 'Venta', buy: 'Compra' }

/** Créditos y ventas eliminados y compras anuladas (incluye los del sistema anterior). */
function Deleted() {
  const [kind, setKind] = useState<(typeof KINDS)[number]['key']>('all')
  const [page, setPage] = useState(1)
  const list = useQuery({
    queryKey: ['admin', 'deleted', kind, page],
    queryFn: () => api<ApiList<DeletedRecord>>('/admin/deleted', { query: { kind, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE } }),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <div className="mb-3 inline-flex rounded-lg border border-slate-200 bg-surface p-0.5 text-sm" role="tablist">
        {KINDS.map((k) => (
          <button key={k.key} role="tab" aria-selected={kind === k.key} onClick={() => { setKind(k.key); setPage(1) }}
            className={`rounded-md px-3 py-1.5 ${kind === k.key ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{k.label}</button>
        ))}
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Documento</th><th className="px-3 py-2">Fecha</th>
              <th className="px-3 py-2">Cliente / proveedor</th><th className="px-3 py-2 text-right">Monto</th>
              <th className="px-3 py-2">Eliminado por</th><th className="px-3 py-2">Cuándo</th><th className="px-3 py-2">Motivo / nota</th>
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((r) => (
              <tr key={`${r.kind}-${r.id}`} className="border-t border-slate-100 align-top hover:bg-slate-50">
                <td className="px-3 py-2">{KIND_LABEL[r.kind]}</td>
                <td className="px-3 py-2 font-medium whitespace-nowrap">{r.document}</td>
                <td className="px-3 py-2 whitespace-nowrap">{fmtDate(r.date)}</td>
                <td className="px-3 py-2">{r.party || '—'}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{money(r.amount)}</td>
                <td className="px-3 py-2">{r.by || '—'}</td>
                <td className="px-3 py-2 whitespace-nowrap">{fmtDateTime(r.at)}</td>
                <td className="max-w-72 px-3 py-2 text-slate-600"><span className="line-clamp-2" title={r.reason ?? ''}>{r.reason || '—'}</span></td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={8}>No hay registros eliminados.</EmptyRow>}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['registro', 'registros']} />
      </div>
    </>
  )
}
