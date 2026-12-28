import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileCode2, Printer, Send } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { downloadFile } from '../lib/download'
import { KIND_LABEL, STATUS, useEDoc, useEmissionPoints, type EDoc, type EDocRow, type EDocStatus } from '../lib/edocs'
import { fmtDate, money } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { toast } from '../lib/toast'
import type { ApiList, ApiResponse, Sale } from '../lib/types'
import { Button, ErrorBox, Field, Input, Modal, Select } from './ui'

export function StatusBadge({ status }: { status: EDocStatus }) {
  const s = STATUS[status]
  return <span title={s.help} className={`inline-block rounded px-1.5 py-px text-[11px] font-semibold ${s.style}`}>{s.label}</span>
}
export const TestBadge = () => <span className="inline-block rounded bg-violet-100 px-1.5 py-px text-[11px] font-semibold text-violet-800">Prueba</span>

/** Un comprobante: respuesta de SUNAT, imprimir, descargar y volver a enviar. */
export function EDocModal({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient()
  const can = useCan()
  const q = useEDoc(id)
  const d = q.data
  const [fix, setFix] = useState<{ doc: string; name: string; address: string } | null>(null)
  const client = fix ?? { doc: d?.client_doc === '-' ? '' : d?.client_doc ?? '', name: d?.client_name ?? '', address: d?.client_address ?? '' }
  const send = useMutation({
    mutationFn: () => api<ApiResponse<EDoc>>(`/edocs/${id}/send`, {
      method: 'POST', body: fix ? { client_doc: fix.doc, client_name: fix.name, client_address: fix.address } : {},
    }).then((r) => r.data),
    onSuccess: (r) => {
      setFix(null)
      qc.setQueryData(['edocs', 'doc', id], r)
      void qc.invalidateQueries({ queryKey: ['edocs'] })
      void qc.invalidateQueries({ queryKey: ['sale'] })
      if (r.status === 'ACEPTADO' || r.status === 'OBSERVADO') toast.success(`${KIND_LABEL[r.kind]} ${r.label} aceptada por SUNAT`)
      else toast.error('SUNAT no la aceptó', r.sunat_message ?? undefined)
    },
  })
  const download = (cdr: boolean) => downloadFile(`/edocs/${id}/file.xml`, cdr ? { cdr: 'true' } : {}).catch((e) => toast.error(e instanceof Error ? e.message : 'No se pudo descargar'))
  const canSend = d && ['PENDIENTE', 'ERROR'].includes(d.status) && can([UI.boleta, UI.factura, UI.comprobantes], 'add')
  const canFiles = can([UI.boleta, UI.factura, UI.comprobantes])
  const set = (p: Partial<typeof client>) => setFix({ ...client, ...p })
  return (
    <Modal wide open title={d ? `${KIND_LABEL[d.kind]} electrónica ${d.label}` : 'Comprobante'} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
        {canSend && <Button variant="secondary" disabled={send.isPending} onClick={() => send.mutate()}><Send size={15} /> {send.isPending ? 'Enviando…' : d.status === 'ERROR' ? 'Corregir y enviar' : 'Enviar a SUNAT'}</Button>}
        {d && <Link to={`/emision/comprobantes/${d.id}/imprimir`}><Button><Printer size={15} /> Imprimir</Button></Link>}
      </>}>
      <ErrorBox error={q.error ?? send.error} />
      {!d ? <p className="text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : (
        <div className="space-y-4 text-sm">
          <div className={`rounded-lg border p-3 ${['RECHAZADO', 'ERROR'].includes(d.status) ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-50'}`}>
            <div className="flex flex-wrap items-center gap-2"><StatusBadge status={d.status} />{d.environment === 'BETA' && <TestBadge />}
              <span className="text-xs">{STATUS[d.status].help}{d.environment === 'BETA' && ' Es de prueba: no tiene valor legal.'}</span></div>
            {d.sunat_message && <p className="mt-2 text-xs whitespace-pre-line"><b>SUNAT{d.sunat_code ? ` (${d.sunat_code})` : ''}:</b> {d.sunat_message}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2"><dt className="text-xs text-slate-500">Empresa</dt><dd className="font-medium">{d.issuer_name}</dd><dd className="text-xs text-slate-500">RUC {d.issuer_ruc}</dd></div>
            <div><dt className="text-xs text-slate-500">Emitida</dt><dd className="font-medium">{fmtDate(d.issued_at)} {d.issued_at.slice(11, 16)}</dd><dd className="text-xs text-slate-500">{d.add_by}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-slate-500">Cliente</dt><dd className="font-medium">{d.client_name}</dd>
              <dd className="text-xs text-slate-500">{[d.client_doc !== '-' && d.client_doc, d.client_address].filter(Boolean).join(' · ')}</dd></div>
            <div><dt className="text-xs text-slate-500">Total</dt><dd className="font-semibold tabular-nums">{money(d.total)}</dd>
              <dd className="text-xs text-slate-500">{d.igv_mode === 'GRAVADO' ? `Incluye IGV ${money(d.igv)}` : 'Exonerado de IGV'}</dd></div>
          </dl>
          {canSend && d.status === 'ERROR' && (
            <fieldset className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
              <legend className="px-1 text-xs font-medium text-slate-600">Si el error es del cliente, corrige aquí</legend>
              <Field label={d.kind === '01' ? 'RUC' : 'DNI'}><Input inputMode="numeric" maxLength={d.kind === '01' ? 11 : 8} value={client.doc} onChange={(e) => set({ doc: e.target.value.replace(/\D/g, '') })} /></Field>
              <Field label={d.kind === '01' ? 'Razón social' : 'Nombre'} className="sm:col-span-2"><Input value={client.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field label="Dirección" className="sm:col-span-3"><Input value={client.address} onChange={(e) => set({ address: e.target.value })} /></Field>
            </fieldset>
          )}
          {canFiles && <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => download(false)}><FileCode2 size={15} /> Descargar XML</Button>
            {d.has_cdr && <Button variant="ghost" onClick={() => download(true)}><FileCode2 size={15} /> Descargar constancia</Button>}
          </div>}
        </div>
      )}
    </Modal>
  )
}

/** Dentro del detalle de una venta: sus comprobantes electrónicos y, si corresponde, el botón para emitir. */
export function SaleEDocs({ sale }: { sale: Sale }) {
  const qc = useQueryClient()
  const can = useCan()
  const [viewing, setViewing] = useState<number | null>(null)
  const [pointId, setPointId] = useState('')
  const [asking, setAsking] = useState(false)
  const docs = useQuery({ queryKey: ['edocs', 'sale', sale.id], queryFn: () => api<ApiList<EDocRow>>('/edocs', { query: { sale_id: sale.id } }).then((r) => r.data) })
  const kind = sale.voucher_type === 'I' ? '01' : '03'
  const allowed = can([kind === '01' ? UI.factura : UI.boleta], 'add')
  const points = useEmissionPoints(allowed ? sale.store_id : null)
  const valid = docs.data?.some((d) => d.environment === 'PRODUCCION' && d.status !== 'RECHAZADO')
  const paper = sale.voucher_type !== 'C' && !sale.edoc_id
  // En producción: un contrato sin boleta, o una venta cuyo comprobante fue rechazado. Las pruebas, siempre.
  const usable = (points.data ?? []).filter((p) => p.environment === 'BETA' || (!valid && !paper))
  const point = usable.find((p) => String(p.id) === pointId) ?? usable[0]
  const emit = useMutation({
    mutationFn: () => api<ApiResponse<EDoc>>('/edocs/emit', { method: 'POST', body: { sale_id: sale.id, point_id: point!.id } }).then((r) => r.data),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['edocs'] }); void qc.invalidateQueries({ queryKey: ['sale'] }); setViewing(r.id) },
    onSettled: () => setAsking(false),
  })
  if (!docs.data?.length && !usable.length) return null
  const test = point?.environment === 'BETA'
  return (
    <section className="rounded-lg border border-slate-200 p-3">
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Comprobante electrónico</h3>
      <ErrorBox error={docs.error ?? emit.error} />
      {docs.data?.map((d) => (
        <button key={d.id} type="button" onClick={() => setViewing(d.id)} className="flex w-full flex-wrap items-center gap-2 rounded px-1 py-1.5 text-left hover:bg-slate-50">
          <span className="font-medium">{KIND_LABEL[d.kind]} {d.label}</span><StatusBadge status={d.status} />{d.environment === 'BETA' && <TestBadge />}
          <span className="ml-auto text-xs text-slate-500">{fmtDate(d.issued_at)} · Ver</span>
        </button>
      ))}
      {point && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {usable.length > 1 && (
            <Select className="!w-auto max-w-full" value={point.id} onChange={(e) => setPointId(e.target.value)} aria-label="Empresa que emite">
              {usable.map((p) => <option key={p.id} value={p.id}>{p.issuer_name} · {kind === '01' ? p.invoice_series : p.ticket_series}{p.environment === 'BETA' ? ' (prueba)' : ''}</option>)}
            </Select>
          )}
          <Button variant="secondary" disabled={emit.isPending} onClick={() => setAsking(true)}><Send size={15} /> {test ? 'Emitir de prueba' : `Emitir ${kind === '01' ? 'factura' : 'boleta'}`}</Button>
        </div>
      )}
      <Modal open={asking} title={test ? '¿Emitir un comprobante de prueba?' : `¿Emitir ${kind === '01' ? 'factura' : 'boleta'} electrónica?`} onClose={() => !emit.isPending && setAsking(false)}
        footer={<><Button variant="secondary" disabled={emit.isPending} onClick={() => setAsking(false)}>Cancelar</Button><Button disabled={emit.isPending} onClick={() => emit.mutate()}>{emit.isPending ? 'Emitiendo…' : 'Sí, emitir'}</Button></>}>
        <div className="space-y-2 text-sm">
          <p>{point?.issuer_name} · serie {kind === '01' ? point?.invoice_series : point?.ticket_series} · cliente {sale.cus_name}.</p>
          {test ? <p className="text-slate-600">Se envía al ambiente de pruebas de SUNAT con los datos de esta venta. No tiene valor legal.</p>
            : <p className="text-slate-600">Se envía a SUNAT con la fecha de hoy y tiene valor legal.</p>}
          {sale.voucher_type === 'C' && <p className="text-slate-600">Incluye solo los productos del contrato; la deuda refinanciada no entra.</p>}
        </div>
      </Modal>
      {viewing && <EDocModal id={viewing} onClose={() => setViewing(null)} />}
    </section>
  )
}
