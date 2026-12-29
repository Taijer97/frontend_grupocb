import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, FileCode2, FileMinus2, Printer, Send, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { downloadFile } from '../lib/download'
import { EMISSION, KIND_LABEL, STATUS, useEDoc, type DocRef, type EDoc, type EDocListRow, type Split, type SplitPart } from '../lib/edocs'
import { fmtDate, isoDate, money } from '../lib/format'
import { newTerms, termProblem, termRows, type Terms } from '../lib/schedule'
import { UI, useCan } from '../lib/permissions'
import { toast } from '../lib/toast'
import type { ApiList, ApiResponse, EmissionState, Sale } from '../lib/types'
import { ExternalModal, ImportedBadge } from './EDocsUnify'
import { NoteForm, NotesList, StatusBadge, TestBadge, VoidBadge, VoidedBadge } from './EDocNote'
import { PaymentTerms, QuotaRows } from './PaymentTerms'
import { VoidForm, VoidPanel } from './EDocVoid'
import { Button, ConfirmDialog, ErrorBox, Field, Input, Modal, Select } from './ui'

/** Etiqueta de un contrato o producto: si ya tiene su comprobante. */
export function EmissionBadge({ state, docs = [] }: { state: EmissionState; docs?: string[] }) {
  const s = EMISSION[state]
  return <span title={s.help} className={`inline-block rounded px-1.5 py-px text-[0.6875rem] font-semibold whitespace-nowrap ${s.style}`}>{s.label}{docs.length > 0 && ` · ${docs.join(' y ')}`}</span>
}

/** Un comprobante, del sistema o importado. Desde una boleta se pasa a su nota, y al revés. */
export function DocModal({ doc, note, onClose }: { doc: DocRef; note?: boolean; onClose: () => void }) {
  const [{ d, noting }, setOpen] = useState({ d: doc, noting: note }) // noting: abrir de una vez el formulario de la nota
  const props = { id: d.id, onClose, noting, onOpen: (to: DocRef) => setOpen({ d: to, noting: false }) }
  return d.source === 'UNIFY' ? <ExternalModal key={d.id} {...props} /> : <OwnModal key={d.id} {...props} />
}

/** Un comprobante del sistema: respuesta de SUNAT, imprimir, descargar y volver a enviar. */
function OwnModal({ id, onClose, onOpen, noting: first }: { id: number; onClose: () => void; onOpen: (d: DocRef) => void; noting?: boolean }) {
  const [noting, setNoting] = useState(!!first)
  const qc = useQueryClient()
  const can = useCan()
  const q = useEDoc(id)
  const d = q.data
  const [fix, setFix] = useState<{ doc: string; name: string; address: string } | null>(null)
  const client = fix ?? { doc: d?.client_doc === '-' ? '' : d?.client_doc ?? '', name: d?.client_name ?? '', address: d?.client_address ?? '' }
  const [reason, setReason] = useState<string | null>(null)
  const [dates, setDates] = useState<string[] | null>(null) // vencimientos corregidos de una factura al crédito
  const send = useMutation({
    mutationFn: () => api<ApiResponse<EDoc>>(`/edocs/${id}/send`, {
      method: 'POST', body: d?.note ? (reason === null ? {} : { reason }) : { ...(fix && { client_doc: fix.doc, client_name: fix.name, client_address: fix.address }), ...(dates && { dates }) },
    }).then((r) => r.data),
    onSuccess: (r) => {
      setFix(null)
      setReason(null)
      setDates(null)
      qc.setQueryData(['edocs', 'doc', id], r)
      void qc.invalidateQueries({ queryKey: ['edocs'] })
      for (const k of ['sale', 'credit', 'credits']) void qc.invalidateQueries({ queryKey: [k] })
      if (r.status === 'ACEPTADO' || r.status === 'OBSERVADO') toast.success(`${KIND_LABEL[r.kind]} ${r.label} aceptada por SUNAT`)
      else toast.error('SUNAT no la aceptó', r.sunat_message ?? undefined)
    },
  })
  const [removing, setRemoving] = useState(false)
  const remove = useMutation({
    mutationFn: () => api(`/edocs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Comprobante de prueba eliminado')
      onClose()
      void qc.invalidateQueries({ queryKey: ['edocs'], predicate: (x) => x.queryKey[1] !== 'doc' }) // el eliminado ya no se vuelve a pedir
      void qc.invalidateQueries({ queryKey: ['sale'] })
    },
    onSettled: () => setRemoving(false),
  })
  const canRemove = d?.environment === 'BETA' && can([UI.comprobantes], 'delete')
  const download = (cdr: boolean) => downloadFile(`/edocs/${id}/file.xml`, cdr ? { cdr: 'true' } : {}).catch((e) => toast.error(e instanceof Error ? e.message : 'No se pudo descargar'))
  const canSend = d && ['PENDIENTE', 'ERROR'].includes(d.status) && can([UI.boleta, UI.factura, UI.comprobantes], 'add')
  const canNote = !!d?.reasons.length && can([UI.comprobantes], 'add')
  const canVoid = !!d?.void_until && !d.void_block && can([UI.comprobantes], 'delete')
  const [voiding, setVoiding] = useState(false)
  const canFiles = can([UI.boleta, UI.factura, UI.comprobantes])
  const set = (p: Partial<typeof client>) => setFix({ ...client, ...p })
  return (
    <Modal wide open title={d ? `${KIND_LABEL[d.kind]} electrónica ${d.label}` : 'Comprobante'} onClose={onClose}
      footer={<>
        {canRemove && <Button variant="secondary" className="mr-auto !text-red-600" disabled={send.isPending || d.status === 'ENVIANDO'} onClick={() => setRemoving(true)}><Trash2 size={15} /> Eliminar</Button>}
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
        {canSend && <Button variant="secondary" disabled={send.isPending} onClick={() => send.mutate()}><Send size={15} /> {send.isPending ? 'Enviando…' : d.status === 'ERROR' ? 'Corregir y enviar' : 'Enviar a SUNAT'}</Button>}
        {canVoid && <Button variant="secondary" onClick={() => setVoiding(true)}><Ban size={15} /> Dar de baja</Button>}
        {canNote && <Button variant="secondary" onClick={() => setNoting(true)}><FileMinus2 size={15} /> Emitir nota</Button>}
        {d && <Link to={`/emision/comprobantes/${d.id}/imprimir`}><Button><Printer size={15} /> Imprimir</Button></Link>}
      </>}>
      <ErrorBox error={q.error ?? send.error ?? remove.error} />
      {!d ? <p className="text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : (
        <div className="space-y-4 text-sm">
          <div className={`rounded-lg border p-3 ${['RECHAZADO', 'ERROR'].includes(d.status) ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-50'}`}>
            <div className="flex flex-wrap items-center gap-2">{d.void_status === 'ACEPTADO' ? <VoidBadge status={d.void_status} /> : <StatusBadge status={d.status} />}{d.voided_by && <VoidedBadge by={d.voided_by} />}{d.environment === 'BETA' && <TestBadge />}
              <span className="text-xs">{d.void_status === 'ACEPTADO' ? 'Ya no es válido.' : STATUS[d.status].help}{d.environment === 'BETA' && ' Es de prueba: no tiene valor legal.'}</span></div>
            {d.sunat_message && <p className="mt-2 text-xs whitespace-pre-line"><b>SUNAT{d.sunat_code ? ` (${d.sunat_code})` : ''}:</b> {d.sunat_message}</p>}
          </div>
          <VoidPanel d={d} canCheck={can([UI.comprobantes], 'delete')} />
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2"><dt className="text-xs text-slate-500">Empresa</dt><dd className="font-medium">{d.issuer_name}</dd><dd className="text-xs text-slate-500">RUC {d.issuer_ruc}</dd></div>
            <div><dt className="text-xs text-slate-500">Emitida</dt><dd className="font-medium">{fmtDate(d.issued_at)} {d.issued_at.slice(11, 16)}</dd><dd className="text-xs text-slate-500">{d.add_by}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-slate-500">Cliente</dt><dd className="font-medium">{d.client_name}</dd>
              <dd className="text-xs text-slate-500">{[d.client_doc !== '-' && d.client_doc, d.client_address].filter(Boolean).join(' · ')}</dd></div>
            <div><dt className="text-xs text-slate-500">Total</dt><dd className="font-semibold tabular-nums">{money(d.total)}</dd>
              <dd className="text-xs text-slate-500">{d.igv_mode === 'GRAVADO' ? `Incluye IGV ${money(d.igv)}` : 'Exonerado de IGV'}</dd></div>
          </dl>
          {d.installments.length > 0 && (
            <div className="rounded-lg border border-slate-200 p-3"><h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Al crédito</h3>
              {canSend && d.status === 'ERROR' ? <QuotaRows amounts={false} rows={d.installments.map((q, i) => ({ date: dates?.[i] ?? q.date, amount: q.amount }))} onChange={(r) => setDates(r.map((x) => x.date))} />
                : d.installments.map((q) => <p key={q.num} className="flex gap-3 text-xs"><span className="text-slate-500">Cuota {q.num}</span><b className="tabular-nums">{money(q.amount)}</b><span>vence el {fmtDate(q.date)}</span></p>)}</div>
          )}
          {d.note && (
            <div className="rounded-lg border border-slate-200 p-3"><p><b>{d.note.code_label}</b> de la {KIND_LABEL[d.note.ref_kind].toLowerCase()}{' '}
              <button type="button" className="font-medium text-brand-700 underline" onClick={() => onOpen({ source: d.note!.ref_external ? 'UNIFY' : 'SISTEMA', id: d.note!.ref_id })}>{d.note.ref_label}</button> del {fmtDate(d.note.ref_date)}</p>
              <p className="text-xs text-slate-500">{d.note.reason}</p></div>
          )}
          <NotesList notes={d.notes} onOpen={onOpen} />
          {canSend && d.status === 'ERROR' && d.note && (
            <Field label="Sustento de la nota"><Input minLength={3} maxLength={250} value={reason ?? d.note.reason} onChange={(e) => setReason(e.target.value)} /></Field>
          )}
          {canSend && d.status === 'ERROR' && !d.note && (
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
      {noting && d && canNote && <NoteForm doc={{ ...d, source: 'SISTEMA' }} onClose={() => setNoting(false)} onDone={(n) => onOpen({ source: 'SISTEMA', id: n.id })} />}
      {voiding && d && canVoid && <VoidForm d={d} onClose={() => setVoiding(false)} />}
      <ConfirmDialog open={removing} busy={remove.isPending} onCancel={() => setRemoving(false)} onConfirm={() => remove.mutate()}
        message={`Se eliminará ${d ? `la ${KIND_LABEL[d.kind].toLowerCase()} de prueba ${d.label}` : 'el comprobante de prueba'}. No se puede deshacer. La venta o el contrato no cambian.`} />
    </Modal>
  )
}

/** Dentro del detalle de un crédito: la boleta electrónica de los productos del contrato. */
export function ContractEDocs({ saleId }: { saleId: number }) {
  const can = useCan()
  const allowed = can([UI.boleta, UI.comprobantes]) && can([UI.ventas, UI.ventaBoleta, UI.ventaFactura])
  const q = useQuery({ queryKey: ['sale', saleId], enabled: allowed, queryFn: () => api<ApiResponse<Sale>>(`/sales/${saleId}`).then((r) => r.data) })
  return q.data ? <SaleEDocs sale={q.data} /> : null
}

const cents = (v: string | null | undefined) => Math.round(Number(v || 0) * 100) || 0

/** Datos del comprobante que se pueden corregir antes de emitir. */
interface Fix { doc: string; name: string; address: string; texts: Record<number, string>; prices: Record<number, string>; reason: string; terms: Terms }

/** Dentro del detalle de una venta: sus comprobantes electrónicos y, por cada empresa con productos en ella, el botón para emitir. */
export function SaleEDocs({ sale }: { sale: Sale }) {
  const qc = useQueryClient()
  const can = useCan()
  const [viewing, setViewing] = useState<DocRef | null>(null)
  const [chosen, setChosen] = useState<Record<number, number>>({})
  const [asking, setAsking] = useState<number | null>(null)
  const [fix, setFix] = useState<Fix | null>(null)
  const docs = useQuery({ queryKey: ['edocs', 'sale', sale.id], queryFn: () => api<ApiList<EDocListRow>>('/edocs', { query: { sale_id: sale.id } }).then((r) => r.data) })
  const kind = sale.voucher_type === 'I' ? '01' : '03'
  const what = kind === '01' ? 'factura' : 'boleta'
  const allowed = can([kind === '01' ? UI.factura : UI.boleta], 'add')
  const split = useQuery({
    queryKey: ['edocs', 'sale-split', sale.id], enabled: allowed,
    queryFn: () => api<ApiResponse<Split>>(`/edocs/sale/${sale.id}/split`).then((r) => r.data),
  })
  const emit = useMutation({
    mutationFn: (v: { issuer: number; fix: Fix; due: number }) => api<ApiResponse<EDoc>>('/edocs/emit', { method: 'POST', body: {
      sale_id: sale.id, issuer_id: v.issuer, chosen, client_doc: v.fix.doc, client_name: v.fix.name, client_address: v.fix.address, // solo las que se cambiaron
      descriptions: Object.fromEntries((split.data?.parts ?? []).filter((p) => v.fix.texts[p.line] !== undefined && v.fix.texts[p.line] !== p.description).map((p) => [p.line, v.fix.texts[p.line]])),
      prices: Object.fromEntries((split.data?.parts ?? []).filter((p) => v.fix.prices[p.line] !== undefined && cents(v.fix.prices[p.line]) !== cents(p.price)).map((p) => [p.line, v.fix.prices[p.line]])),
      price_reason: v.fix.reason, installments: kind === '01' ? termRows(v.fix.terms, v.due) : [],
    } }).then((r) => r.data),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['edocs'] }); for (const k of ['sale', 'credit', 'credits']) void qc.invalidateQueries({ queryKey: [k] }); setAsking(null); setViewing({ source: 'SISTEMA', id: r.id }) }, // si falla, la ventana queda abierta con lo que se corrigió
  })
  const paper = sale.voucher_type !== 'C' && !sale.edoc_id // ya tiene comprobante físico: solo pruebas
  const companies = (split.data?.companies ?? []).filter((c) => c.environment !== 'OFF')
  const active = allowed && companies.some((c) => c.environment === 'BETA' || !paper)
  if (!docs.data?.length && !active) return null
  const parts = active ? (split.data?.parts ?? []) : []
  const all = split.data?.companies ?? []
  const name = (id: number) => all.find((c) => c.id === id)?.name ?? ''
  const owner = (p: SplitPart) => p.issuer_id ?? chosen[p.line] ?? null
  const groups = all.map((c) => ({ ...c, parts: parts.filter((p) => owner(p) === c.id) })).filter((g) => g.parts.length > 0)
  const doubtful = parts.filter((p) => p.state === 'ELEGIR' && !p.issued)
  const orphan = parts.filter((p) => p.state === 'SIN_EMPRESA' && !p.issued)
  const sumCents = (ps: SplitPart[]) => ps.reduce((t, p) => t + Math.round(Number(p.price) * 100) * p.quantity, 0)
  const sum = (ps: SplitPart[]) => money(sumCents(ps) / 100)
  const target = groups.find((g) => g.id === asking)
  const issued = target && fix ? target.parts.reduce((t, p) => t + cents(fix.prices[p.line]) * p.quantity, 0) : 0 // céntimos, con los precios corregidos
  const owed = sale.installments.filter((q) => !q.paid_date) // factura al crédito: lo que falta cobrar
  const owedCents = owed.reduce((t, q) => t + cents(q.amount), 0)
  const real = target?.environment === 'PRODUCCION' // la factura real repite lo que dice la venta
  const due = real && owedCents ? owedCents : issued // lo que se reparte en cuotas
  const repriced = !!target && !!fix && target.parts.some((p) => cents(fix.prices[p.line]) !== cents(p.price))
  const ask = (g: { id: number; environment: string; parts: SplitPart[] }) => {
    emit.reset()
    setFix({ doc: sale.cus_idn ?? '', name: sale.cus_name ?? '', address: sale.cus_address ?? '', texts: Object.fromEntries(g.parts.map((p) => [p.line, p.description])),
      prices: Object.fromEntries(g.parts.map((p) => [p.line, p.price ?? ''])), reason: '',
      terms: owed.length && groups.length === 1 ? { credit: true, initial: g.environment === 'PRODUCCION' ? '' : ((sumCents(g.parts) - owedCents) / 100).toFixed(2), n: String(owed.length), first: owed[0].date, custom: owed.map((q) => ({ date: q.date, amount: q.amount })) } : newTerms(isoDate()) })
    setAsking(g.id)
  }
  const config = can([UI.emisionConfig]) && <Link to="/emision/configuracion" className="font-medium text-brand-700 underline">Configurar</Link>
  return (
    <section className="rounded-lg border border-slate-200 p-3">
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Comprobantes electrónicos</h3>
      <ErrorBox error={docs.error ?? split.error} />
      {docs.data?.map((d) => (
        <button key={`${d.source}-${d.id}`} type="button" onClick={() => setViewing(d)} className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded px-1 py-1.5 text-left hover:bg-slate-50">
          <span className="font-medium">{KIND_LABEL[d.kind]} {d.label}</span>{d.source === 'UNIFY' ? <ImportedBadge /> : d.void_status !== 'ACEPTADO' && <StatusBadge status={d.status} />}<VoidBadge status={d.void_status} />{d.voided_by && <VoidedBadge by={d.voided_by} />}{d.environment === 'BETA' && <TestBadge />}
          <span className="ml-auto text-xs text-slate-500">{money(d.total)} · {fmtDate(d.issued_at)} · Ver</span>
          <span className="w-full text-xs text-slate-500">{d.issuer_name}</span>
        </button>
      ))}
      {active && split.isPending && <p className="text-xs text-slate-500">Revisando de qué almacén salió cada producto…</p>}
      {doubtful.length > 0 && (
        <div className="mt-2 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
          <p>No se sabe con certeza de qué almacén salió. Elige qué empresa lo emite:</p>
          {doubtful.map((p) => <IssuerPicker key={p.line} part={p} name={name} value={chosen[p.line]} onChange={(v) => setChosen((c) => ({ ...c, [p.line]: v }))} />)}
        </div>
      )}
      {orphan.length > 0 && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
          {orphan.map((p) => p.description).join(', ')}: salió de {[...new Set(orphan.flatMap((p) => p.warehouses))].join(' y ')}, que no tiene empresa asignada. {config}
        </p>
      )}
      {groups.map((g) => {
        const left = g.parts.filter((p) => !p.issued)
        const test = g.environment === 'BETA'
        return (
          <div key={g.id} className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
            <div className="min-w-0 flex-1 basis-48"><p className="text-xs font-semibold">{g.name}</p>
              <p className="text-xs text-slate-500">{g.parts.map((p) => `${p.quantity} × ${p.description}`).join(' · ')}</p></div>
            {g.environment === 'OFF' ? <span className="text-xs text-slate-500">Emisión apagada</span>
              : !g.point ? <span className="text-xs text-slate-500">Falta su punto de emisión en {sale.store_name}. {config}</span>
              : !test && left.length === 0 ? <span className="text-xs text-brand-700">Emitida</span>
              : !test && paper ? <span className="text-xs text-slate-500">Ya tiene comprobante físico</span>
              : <Button variant="secondary" disabled={emit.isPending} onClick={() => ask(g)}><Send size={15} /> {test ? 'Emitir de prueba' : `Emitir ${what}`} · {sum(g.parts)}</Button>}
          </div>
        )
      })}
      <Modal wide open={!!target} title={target?.environment === 'BETA' ? '¿Emitir un comprobante de prueba?' : `¿Emitir ${what} electrónica?`} onClose={() => !emit.isPending && setAsking(null)}
        footer={<><Button variant="secondary" disabled={emit.isPending} onClick={() => setAsking(null)}>Cancelar</Button><Button type="submit" form="emit-form" disabled={emit.isPending || (kind === '01' && !!fix && !!termProblem(fix.terms, due, isoDate()))}>{emit.isPending ? 'Emitiendo…' : 'Sí, emitir'}</Button></>}>
        {target && fix && <form id="emit-form" className="space-y-3 text-sm" onSubmit={(e) => { e.preventDefault(); if (!termProblem(fix.terms, due, isoDate())) emit.mutate({ issuer: target.id, fix, due }) }}>
          <ErrorBox error={emit.error} />
          <p>{target.name} · serie {kind === '01' ? target.point?.invoice_series : target.point?.ticket_series} · <b>{money(issued / 100)}</b></p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label={kind === '01' ? 'RUC *' : 'DNI'}><Input inputMode="numeric" required={kind === '01'} pattern={kind === '01' ? '[0-9]{11}' : '[0-9]{8}'} title={kind === '01' ? '11 dígitos' : '8 dígitos'}
              maxLength={kind === '01' ? 11 : 8} value={fix.doc} onChange={(e) => setFix({ ...fix, doc: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label={kind === '01' ? 'Razón social *' : 'Nombre del cliente *'} className="sm:col-span-2"><Input required maxLength={255} value={fix.name} onChange={(e) => setFix({ ...fix, name: e.target.value })} /></Field>
            <Field label={kind === '01' ? 'Dirección *' : 'Dirección'} className="sm:col-span-3"><Input required={kind === '01'} maxLength={255} value={fix.address} onChange={(e) => setFix({ ...fix, address: e.target.value })} /></Field>
          </div>
          <fieldset className="space-y-2"><legend className="mb-1.5 text-xs font-medium text-slate-700">Productos</legend>
            {target.parts.map((p) => (
              <div key={`${p.line}-${p.quantity}`} className="flex flex-wrap items-center gap-2">
                <span className="w-8 shrink-0 tabular-nums">{p.quantity} ×</span>
                <textarea className="min-w-0 rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 flex-1 basis-52 max-sm:order-last max-sm:basis-full" rows={p.description.length > 60 ? 3 : 2} required maxLength={Math.max(500, p.description.length)} aria-label={`Descripción de ${p.description}`}
                  value={fix.texts[p.line] ?? ''} onChange={(e) => setFix({ ...fix, texts: { ...fix.texts, [p.line]: e.target.value } })} />
                <label className="ml-auto flex shrink-0 items-center gap-1.5">S/ <Input className="!w-28 text-right tabular-nums" required inputMode="decimal" pattern="[0-9]{1,6}([.][0-9]{1,2})?" title="Precio con hasta 2 decimales, por ejemplo 1250.50"
                  aria-label={`Precio de ${p.description}`} value={fix.prices[p.line] ?? ''} onChange={(e) => setFix({ ...fix, prices: { ...fix.prices, [p.line]: e.target.value.replace(',', '.') } })} /></label>
              </div>
            ))}
          </fieldset>
          {kind === '01' && (!real || owedCents > 0) && <PaymentTerms value={fix.terms} onChange={(terms) => setFix({ ...fix, terms })} total={due} locked={real} />}
          <p className="text-xs text-slate-500">Lo que corrijas sale solo en el comprobante: {sale.voucher_type === 'C' ? 'el contrato' : 'la venta'} no cambia.</p>
          {repriced && <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            <p>{sale.voucher_type === 'C' ? 'En el contrato' : 'En la venta'} estos productos suman <b>{sum(target.parts)}</b> y el comprobante saldrá por <b>{money(issued / 100)}</b>. Debe decir el valor real de la operación; la deuda y las cuotas no cambian.</p>
            <Field label="Motivo del cambio de precio *"><Input required minLength={3} maxLength={200} value={fix.reason} onChange={(e) => setFix({ ...fix, reason: e.target.value })} /></Field>
          </div>}
          {target.environment === 'BETA' ? <p className="text-slate-600">Se envía al ambiente de pruebas de SUNAT con los datos de esta venta. No tiene valor legal.</p>
            : <p className="text-slate-600">Se envía a SUNAT con la fecha de hoy y tiene valor legal.</p>}
          {sale.voucher_type === 'C' && <p className="text-slate-600">La deuda refinanciada no entra.</p>}
        </form>}
      </Modal>
      {viewing && <DocModal doc={viewing} onClose={() => setViewing(null)} />}
    </section>
  )
}

/** Elegir la empresa de un producto que pudo salir de almacenes de varias. */
export function IssuerPicker({ part, name, value, onChange }: { part: SplitPart; name: (id: number) => string; value?: number; onChange: (id: number) => void }) {
  return (
    <label className="flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 basis-40"><b>{part.quantity} × {part.description}</b>{part.warehouses.length > 0 && ` · ${part.warehouses.join(' o ')}`}</span>
      <Select className="!w-auto max-w-full" value={value ?? ''} onChange={(e) => onChange(Number(e.target.value))}>
        <option value="" disabled>— Elegir empresa —</option>{part.options.map((o) => <option key={o} value={o}>{name(o)}</option>)}
      </Select></label>
  )
}
