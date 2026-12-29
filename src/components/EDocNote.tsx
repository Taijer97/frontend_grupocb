import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../lib/api'
import { KIND_LABEL, STATUS, VOID_STATUS, type DocRef, type EDoc, type EDocListRow, type EDocStatus, type ExternalDoc, type NotesInfo, type VoidStatus } from '../lib/edocs'
import { fmtDate, money } from '../lib/format'
import type { ApiList, ApiResponse } from '../lib/types'
import { Button, ErrorBox, Field, Input, Modal, Select, useDebounced } from './ui'

export function StatusBadge({ status }: { status: EDocStatus }) {
  const s = STATUS[status]
  return <span title={s.help} className={`inline-block rounded px-1.5 py-px text-[0.6875rem] font-semibold ${s.style}`}>{s.label}</span>
}
/** Una boleta o factura que una nota de crédito dejó sin efecto. */
export const VoidedBadge = ({ by }: { by: string }) => <span title={`Anulada con la nota de crédito ${by}`} className="inline-block rounded bg-slate-200 px-1.5 py-px text-[0.6875rem] font-semibold text-slate-700">Anulada</span>
/** La baja de un comprobante ante SUNAT. */
export function VoidBadge({ status }: { status: VoidStatus | null }) {
  if (!status) return null
  const s = VOID_STATUS[status]
  return <span title={s.help} className={`inline-block rounded px-1.5 py-px text-[0.6875rem] font-semibold ${s.style}`}>{s.label}</span>
}
export const TestBadge = () => <span className="inline-block rounded bg-violet-100 px-1.5 py-px text-[0.6875rem] font-semibold text-violet-800">Prueba</span>

/** Las notas de una boleta o factura. */
export function NotesList({ notes, onOpen }: { notes: NotesInfo['notes']; onOpen: (d: DocRef) => void }) {
  if (!notes.length) return null
  return (
    <div className="rounded-lg border border-slate-200 p-3"><h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Sus notas</h3>
      {notes.map((n) => (
        <button key={`${n.source}-${n.id}`} type="button" onClick={() => onOpen(n)} className="flex w-full flex-wrap items-center gap-x-2 rounded px-1 py-1.5 text-left hover:bg-slate-50">
          <span className="font-medium">{KIND_LABEL[n.kind]} {n.label}</span>{n.status && n.void_status !== 'ACEPTADO' && <StatusBadge status={n.status} />}<VoidBadge status={n.void_status} />{n.environment === 'BETA' && <TestBadge />}
          <span className="ml-auto text-xs text-slate-500">{money(n.total)} · Ver</span>
          {n.code_label && <span className="w-full text-xs text-slate-500">{n.code_label}</span>}
        </button>
      ))}</div>
  )
}

/** Buscar la boleta o factura a la que se le emitirá la nota. */
export function NotePicker({ onPick, onClose }: { onPick: (d: EDocListRow) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const search = useDebounced(q.trim())
  const query = { q: search, notable: 'true', take: 10 }
  const list = useQuery({ queryKey: ['edocs', 'notable', query], enabled: search.length > 1, queryFn: () => api<ApiList<EDocListRow>>('/edocs', { query }), placeholderData: keepPreviousData })
  const rows = search.length > 1 ? list.data?.data ?? [] : []
  return (
    <Modal wide open title="¿Sobre qué boleta o factura?" onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Cancelar</Button>}>
      <div className="space-y-3 text-sm">
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Número (B001-123), DNI, RUC o nombre del cliente" aria-label="Buscar boleta o factura" />
        <ErrorBox error={list.error} />
        <div className="divide-y divide-slate-100">
          {rows.map((d) => (
            <button key={`${d.source}-${d.id}`} type="button" onClick={() => onPick(d)} className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 px-1 py-2 text-left hover:bg-slate-50">
              <span className="font-medium">{KIND_LABEL[d.kind]} {d.label}</span>{d.environment === 'BETA' && <TestBadge />}<span className="ml-auto tabular-nums">{money(d.total)}</span>
              <span className="w-full text-xs text-slate-500">{d.client_name}{d.client_doc !== '-' && ` · ${d.client_doc}`} · {fmtDate(d.issued_at)} · {d.issuer_name}</span>
            </button>
          ))}
        </div>
        {search.length > 1 && list.data && !list.isFetching && rows.length === 0 && <p className="text-slate-500">No hay boletas ni facturas aceptadas con esos datos.</p>}
        {rows.length > 0 && (list.data?.total ?? 0) > rows.length && <p className="text-xs text-slate-500">Hay {list.data!.total} resultados: escribe más datos para encontrar la que buscas.</p>}
      </div>
    </Modal>
  )
}

const cents = (v: string) => Math.round(Number(v || 0) * 100) || 0

/** Qué pasa después, según el motivo: la nota no registra nada más en el sistema. */
function consequence(kind: string, code: string, what: string) {
  if (kind === '08') return 'Aumenta lo que dice el comprobante. La deuda y las cuotas no cambian: regístralo aparte.'
  if (code === '01' || code === '02') return `Cuando SUNAT la acepte, la ${what} queda anulada y sus productos se podrán emitir otra vez. La venta o el contrato no se elimina.`
  if (code === '06' || code === '07') return 'La devolución del producto al stock y del dinero se registra aparte: la nota no los cambia.'
  return 'Baja lo que dice el comprobante. La deuda y las cuotas no cambian: regístralo aparte.'
}

type Target = Pick<EDoc, 'id' | 'kind' | 'label' | 'client_name' | 'total' | 'credit_left' | 'reasons' | 'igv_mode' | 'environment'> &
  ({ source: 'SISTEMA'; items: EDoc['items'] } | { source: 'UNIFY'; sales: ExternalDoc['sales'] })

/** Emitir una nota de crédito o débito sobre una boleta o factura aceptada, del sistema o importada. */
export function NoteForm({ doc, onClose, onDone }: { doc: Target; onClose: () => void; onDone: (n: EDoc) => void }) {
  const qc = useQueryClient()
  const [kind, setKind] = useState(doc.reasons[0].kind)
  const [code, setCode] = useState('')
  const [reason, setReason] = useState('')
  const [amount, setAmount] = useState('')
  const [qty, setQty] = useState<Record<number, string>>({})
  const items = doc.source === 'SISTEMA' ? doc.items : [] // de una importada no se conocen las cantidades: siempre va por importe
  const what = KIND_LABEL[doc.kind].toLowerCase()
  const kinds = [...new Set(doc.reasons.map((r) => r.kind))]
  const picked = doc.reasons.find((r) => r.kind === kind && r.code === code)
  const total = picked?.scope === 'TODO' ? cents(doc.total) : picked?.scope === 'MONTO' ? cents(amount)
    : items.reduce((t, i, k) => t + cents(i.price) * (Number(qty[k]) || 0), 0)
  const test = doc.environment === 'BETA'
  const save = useMutation({
    mutationFn: () => api<ApiResponse<EDoc>>(`/edocs/${doc.source === 'UNIFY' ? 'external/' : ''}${doc.id}/notes`, { method: 'POST', body: {
      kind, code, reason, ...(picked?.scope === 'MONTO' && { amount }),
      ...(picked?.scope === 'PRODUCTOS' && { items: Object.fromEntries(Object.entries(qty).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])) }),
    } }).then((r) => r.data),
    onSuccess: (n) => {
      for (const k of ['edocs', 'sale', 'sales', 'credit', 'credits']) void qc.invalidateQueries({ queryKey: [k] })
      onDone(n)
    },
  })
  return (
    <Modal wide open title={`Emitir nota sobre la ${what} ${doc.label}`} onClose={() => !save.isPending && onClose()}
      footer={<><Button variant="secondary" disabled={save.isPending} onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="note-form" disabled={save.isPending || total <= 0}>{save.isPending ? 'Emitiendo…' : `Emitir ${KIND_LABEL[kind].toLowerCase()}${total > 0 ? ` · ${money(total / 100)}` : ''}`}</Button></>}>
      <form id="note-form" className="space-y-3 text-sm" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <ErrorBox error={save.error} />
        <p>{doc.client_name} · total {money(doc.total)}{doc.credit_left !== doc.total && <> · queda por acreditar <b>{money(doc.credit_left)}</b></>}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Tipo de nota *"><Select value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setCode('') }}>
            {kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}: {k === '07' ? 'anula o rebaja' : 'aumenta'}</option>)}</Select></Field>
          <Field label="Motivo *"><Select required value={code} onChange={(e) => setCode(e.target.value)}>
            <option value="">— Elegir —</option>{doc.reasons.filter((r) => r.kind === kind).map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}</Select></Field>
        </div>
        {picked?.scope === 'PRODUCTOS' && (
          <fieldset className="space-y-2"><legend className="mb-1.5 text-xs font-medium text-slate-700">Cantidad que se devuelve</legend>
            {items.map((i, k) => (
              <label key={k} className="flex items-center gap-3"><Input type="number" className="!w-20 shrink-0 text-right" min={0} max={i.left} step={1} disabled={i.left === 0} placeholder="0" value={qty[k] ?? ''} onChange={(e) => setQty({ ...qty, [k]: e.target.value })} />
                <span className="min-w-0 flex-1"><span className="block">{i.description}</span><span className="text-xs text-slate-500">{i.left === 0 ? 'Ya devuelto' : `de ${i.left} · ${money(i.price)} c/u`}</span></span></label>
            ))}
          </fieldset>
        )}
        {picked?.scope === 'MONTO' && (
          <Field label={`Importe${doc.igv_mode === 'GRAVADO' ? ', con IGV incluido' : ''} *`}><Input className="sm:!w-48" required inputMode="decimal" pattern="[0-9]{1,6}([.][0-9]{1,2})?" title="Importe con hasta 2 decimales, por ejemplo 1250.50"
            value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} /></Field>
        )}
        <Field label="Sustento *"><Input required minLength={3} maxLength={250} placeholder="Sale impreso en la nota, por ejemplo: el cliente devolvió el equipo" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        {picked && <p className="text-slate-600">{consequence(kind, code, what)}</p>}
        <p className="text-slate-600">{test ? `Se envía al ambiente de pruebas de SUNAT. No tiene valor legal${doc.source === 'UNIFY' ? ` y la ${what} real no cambia` : ''}.` : 'Se envía a SUNAT con la fecha de hoy y tiene valor legal. No se puede eliminar.'}</p>
        {doc.source === 'UNIFY' && !test && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Antes de emitir, confirma que SUNAT aceptó la {what} original: si no la tiene registrada, rechazará la nota.</p>}
      </form>
    </Modal>
  )
}
