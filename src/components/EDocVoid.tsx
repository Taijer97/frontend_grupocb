import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileCode2, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { downloadFile } from '../lib/download'
import { KIND_LABEL, VOID_FAILED, VOID_STATUS, type EDoc } from '../lib/edocs'
import { fmtDate } from '../lib/format'
import { toast } from '../lib/toast'
import type { ApiResponse } from '../lib/types'
import { Button, ErrorBox, Field, Input, Modal } from './ui'

const REASONS = ['Error en los datos del cliente', 'Error en el producto o el precio', 'Emitido por duplicado', 'La venta no se realizó']

function useRefresh(id: number) {
  const qc = useQueryClient()
  return (r: EDoc) => {
    qc.setQueryData(['edocs', 'doc', id], r)
    for (const k of ['edocs', 'sale', 'sales', 'credit', 'credits']) void qc.invalidateQueries({ queryKey: [k] })
  }
}

/** Cómo va la baja de un comprobante. */
export function VoidPanel({ d, canCheck }: { d: EDoc; canCheck: boolean }) {
  const refresh = useRefresh(d.id)
  const check = useMutation({ mutationFn: () => api<ApiResponse<EDoc>>(`/edocs/${d.id}/void/check`, { method: 'POST' }).then((r) => r.data), onSuccess: refresh })
  const v = d.void
  if (!v) return null
  const s = VOID_STATUS[v.status]
  const failed = VOID_FAILED.includes(v.status)
  const waiting = !failed && v.status !== 'ACEPTADO'
  return (
    <div className={`space-y-1 rounded-lg border p-3 ${failed ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-50'}`}>
      <p className="flex flex-wrap items-center gap-2"><span className={`rounded px-1.5 py-px text-[0.6875rem] font-semibold ${s.style}`}>{s.label}</span><span className="text-xs">{s.help}</span></p>
      <p className="text-xs">{v.name} {v.label} · {v.add_by} · {fmtDate(v.add_time)} {v.add_time.slice(11, 16)}</p>
      <p className="text-xs">Motivo: {v.reason}</p>
      {v.sunat_message && <p className="text-xs whitespace-pre-line"><b>SUNAT{v.sunat_code ? ` (${v.sunat_code})` : ''}:</b> {v.sunat_message}</p>}
      <ErrorBox error={check.error} />
      {waiting && canCheck && <Button variant="ghost" disabled={check.isPending} onClick={() => check.mutate()}><RefreshCw size={15} /> {check.isPending ? 'Consultando…' : 'Consultar a SUNAT'}</Button>}
      {v.has_cdr && <Button variant="ghost" onClick={() => downloadFile(`/edocs/${d.id}/void.xml`).catch((e) => toast.error(e instanceof Error ? e.message : 'No se pudo descargar'))}><FileCode2 size={15} /> Constancia de la baja</Button>}
    </div>
  )
}

/** Pedir a SUNAT la baja de un comprobante que no se entregó al cliente. */
export function VoidForm({ d, onClose }: { d: EDoc; onClose: () => void }) {
  const refresh = useRefresh(d.id)
  const [reason, setReason] = useState('')
  const [kept, setKept] = useState(false)
  const what = KIND_LABEL[d.kind].toLowerCase()
  const send = useMutation({
    mutationFn: () => api<ApiResponse<EDoc>>(`/edocs/${d.id}/void`, { method: 'POST', body: { reason } }).then((r) => r.data),
    onSuccess: (r) => { refresh(r); toast.success('Baja enviada a SUNAT', 'La respuesta tarda unos segundos.'); onClose() },
  })
  return (
    <Modal open title={`Dar de baja la ${what} ${d.label}`} onClose={() => !send.isPending && onClose()}
      footer={<><Button variant="secondary" disabled={send.isPending} onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="void-form" variant="danger" disabled={send.isPending || !kept}>{send.isPending ? 'Enviando…' : 'Dar de baja'}</Button></>}>
      <form id="void-form" className="space-y-3 text-sm" onSubmit={(e) => { e.preventDefault(); send.mutate() }}>
        <ErrorBox error={send.error} />
        <p>Es para un comprobante emitido por error que <b>no se entregó al cliente</b>. Se puede hasta el {fmtDate(d.void_until!)} y no se puede deshacer.</p>
        <Field label="Motivo *"><Input required minLength={3} maxLength={100} list="void-reasons" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <datalist id="void-reasons">{REASONS.map((r) => <option key={r} value={r} />)}</datalist>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={kept} onChange={(e) => setKept(e.target.checked)} /> La {what} no se entregó al cliente</label>
        <p className="text-slate-600">{d.note ? 'Cuando SUNAT la acepte, la nota deja de contar y el comprobante que modificaba vuelve a como estaba.'
          : 'Cuando SUNAT la acepte, sus productos se podrán emitir otra vez.'} La venta o el contrato no cambian.</p>
        {d.environment === 'BETA' && <p className="text-slate-600">Se envía al ambiente de pruebas de SUNAT. No tiene valor legal.</p>}
      </form>
    </Modal>
  )
}
