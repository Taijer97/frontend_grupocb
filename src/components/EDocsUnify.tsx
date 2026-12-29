import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileMinus2, FileSpreadsheet, Link2, Link2Off, Printer, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { KIND_LABEL, useExternal, type DocRef, type ExternalDoc, type UnifyImport, type UnifyInfo } from '../lib/edocs'
import { fmtDate, money } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { toast } from '../lib/toast'
import type { ApiResponse } from '../lib/types'
import { NoteForm, NotesList, VoidedBadge } from './EDocNote'
import { Button, ConfirmDialog, ErrorBox, Field, Modal, Select } from './ui'

export const ImportedBadge = () => <span title="Comprobante emitido" className="inline-block rounded bg-brand-100 px-1.5 py-px text-[0.6875rem] font-semibold text-brand-800">Emitido</span>

const n = (x: number) => x.toLocaleString('es-PE')
const plural = (x: number) => `${n(x)} comprobante${x === 1 ? '' : 's'}`

/** Un comprobante importado de Unify y el contrato al que corresponde. */
export function ExternalModal({ id, onClose, onOpen, noting: first }: { id: number; onClose: () => void; onOpen: (d: DocRef) => void; noting?: boolean }) {
  const [noting, setNoting] = useState(!!first)
  const q = useExternal(id)
  const d = q.data
  const qc = useQueryClient()
  const can = useCan()
  const [asking, setAsking] = useState(false)
  const link = useMutation({
    mutationFn: (linked: boolean) => api<ApiResponse<ExternalDoc>>(`/edocs/external/${id}/link`, { method: 'PUT', body: { linked } }).then((r) => r.data),
    onSuccess: (r, linked) => {
      qc.setQueryData(['edocs', 'external', id], r)
      for (const k of ['edocs', 'credit', 'credits', 'sale']) void qc.invalidateQueries({ queryKey: [k] })
      toast.success(!linked ? 'Contrato desvinculado' : r.sales.length ? 'Contrato vinculado' : 'No se encontró un contrato que coincida')
    },
    onSettled: () => setAsking(false),
  })
  const editable = can([UI.comprobantes], 'edit')
  const canNote = !!d?.reasons.length && can([UI.comprobantes], 'add')
  return (
    <Modal wide open title={d ? `${KIND_LABEL[d.kind]} electrónica ${d.label}` : 'Comprobante'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cerrar</Button>{canNote && <Button variant="secondary" onClick={() => setNoting(true)}><FileMinus2 size={15} /> Emitir nota</Button>}{d && <Link to={`/emision/comprobantes/importado/${d.id}/imprimir`}><Button><Printer size={15} /> Imprimir</Button></Link>}</>}>
      <ErrorBox error={q.error ?? link.error} />
      {!d ? <p className="text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : (
        <div className="space-y-4 text-sm">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2"><dt className="text-xs text-slate-500">Empresa</dt><dd className="font-medium">{d.issuer_name}</dd><dd className="text-xs text-slate-500">RUC {d.issuer_ruc}</dd></div>
            <div><dt className="text-xs text-slate-500">Fecha</dt><dd className="font-medium">{fmtDate(d.issue_date)}</dd><dd className="flex flex-wrap gap-1"><ImportedBadge />{d.voided_by && <VoidedBadge by={d.voided_by} />}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-slate-500">Cliente</dt><dd className="font-medium">{d.client_name}</dd>{d.client_doc !== '-' && <dd className="text-xs text-slate-500">{d.client_doc}</dd>}</div>
            <div><dt className="text-xs text-slate-500">Total</dt><dd className="font-semibold tabular-nums">{money(d.total)}</dd>
              <dd className="text-xs text-slate-500">{Number(d.igv) ? `Incluye IGV ${money(d.igv)}` : 'Sin IGV'}</dd></div>
            <div><dt className="text-xs text-slate-500">Punto de venta</dt><dd className="font-medium">{d.point ?? '—'}</dd></div>
            {d.ref && <div><dt className="text-xs text-slate-500">Modifica a</dt><dd className="font-medium">{d.ref}</dd></div>}
            {d.description && <div className="col-span-full"><dt className="text-xs text-slate-500">Productos</dt><dd className="break-words whitespace-pre-line">{d.description}</dd></div>}
          </dl>
          <NotesList notes={d.notes} onOpen={onOpen} />
          {(d.sales.length > 0 || d.unlinked) && <section className="space-y-2 rounded-lg border border-slate-200 p-3">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{d.sales.some((s) => !s.credit_id) ? 'Venta' : 'Contrato'}</h3>
            {d.sales.map((s) => (
              <div key={s.sale_id}>
                <Link to={s.credit_id ? `/creditos?ver=${s.credit_id}` : `/creditos/ventas?ver=${s.sale_id}`} className="font-medium text-brand-700 hover:underline">{s.number}</Link>
                <span className="text-xs text-slate-500"> · {fmtDate(s.date)} · {s.by_serial ? 'coincide el número de serie' : 'coinciden el documento y el importe'}</span>
                <p className="text-xs text-slate-600">{s.items.join(' · ')}</p>
              </div>
            ))}
            {d.sales.length === 0 && <p className="text-xs text-slate-600">Se marcó que no correspondía al contrato encontrado.</p>}
            {editable && (d.sales.length > 0
              ? <Button variant="ghost" disabled={link.isPending} onClick={() => setAsking(true)}><Link2Off size={15} /> No corresponde</Button>
              : <Button variant="ghost" disabled={link.isPending} onClick={() => link.mutate(true)}><Link2 size={15} /> {link.isPending ? 'Buscando…' : 'Volver a buscar su contrato'}</Button>)}
          </section>}
          <p className="text-xs text-slate-500">Registrado en el sistema el {fmtDate(d.add_time)}{d.add_by && ` por ${d.add_by}`}.</p>
        </div>
      )}
      {noting && d && canNote && <NoteForm doc={{ ...d, source: 'UNIFY' }} onClose={() => setNoting(false)} onDone={(n) => onOpen({ source: 'SISTEMA', id: n.id })} />}
      <ConfirmDialog confirmLabel="Sí, separar" open={asking} busy={link.isPending} onCancel={() => setAsking(false)} onConfirm={() => link.mutate(false)}
        message={`Se separará ${d?.label ?? 'el comprobante'} de ${d?.sales.map((s) => s.number).join(', ') ?? 'su contrato'}. Esos productos volverán a salir sin emitir y se podrán emitir desde aquí.`} />
    </Modal>
  )
}

/** Sube el Excel de Unify (Reportes › Facturación): primero muestra qué trae y luego se confirma. */
export function UnifyImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const can = useCan()
  const info = useQuery({ queryKey: ['edocs', 'external', 'info'], queryFn: () => api<ApiResponse<UnifyInfo>>('/edocs/external').then((r) => r.data) })
  const [issuer, setIssuer] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [removing, setRemoving] = useState(false)
  const send = (step: 'preview' | 'import') => api<ApiResponse<UnifyImport>>(`/edocs/external/${step}`, { method: 'POST', query: { issuer_id: issuer }, file: file! }).then((r) => r.data)
  const refresh = () => { for (const k of ['edocs', 'credits', 'credit', 'sale']) void qc.invalidateQueries({ queryKey: [k] }) }
  const match = useMutation({
    mutationFn: () => api<ApiResponse<{ linked: number; changed: number }>>('/edocs/external/match', { method: 'POST' }).then((r) => r.data),
    onSuccess: (r) => { refresh(); toast.success(`${plural(r.linked)} con su contrato o venta`, r.changed ? undefined : 'No hubo cambios') },
  })
  const preview = useMutation({ mutationFn: () => send('preview') })
  const save = useMutation({
    mutationFn: () => send('import'),
    onSuccess: (r) => { refresh(); toast.success(`${plural(r.new)} importado${r.new === 1 ? '' : 's'}`, r.linked ? `En total, ${n(r.linked)} corresponden a un contrato o venta` : undefined); setFile(null); preview.reset() },
  })
  const remove = useMutation({
    mutationFn: () => api<ApiResponse<number>>(`/edocs/external/issuer/${issuer}`, { method: 'DELETE' }),
    onSuccess: (r) => { refresh(); preview.reset(); toast.success(`${plural(r.data)} de Unify quitado${r.data === 1 ? '' : 's'}`) },
    onSettled: () => setRemoving(false),
  })
  const busy = preview.isPending || save.isPending || remove.isPending || match.isPending
  const company = info.data?.issuers.find((i) => String(i.issuer_id) === issuer)
  const p = preview.data
  const reset = () => { preview.reset(); save.reset(); remove.reset() }
  return (
    <Modal wide open title="Importar de Unify" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cerrar</Button>
        {p ? <Button disabled={busy || p.new === 0} onClick={() => save.mutate()}>{save.isPending ? 'Importando…' : p.new === 0 ? 'Nada nuevo que importar' : `Importar ${n(p.new)}`}</Button>
          : <Button disabled={busy || !issuer || !file || !!info.data?.missing} onClick={() => preview.mutate()}>{preview.isPending ? 'Leyendo…' : 'Revisar archivo'}</Button>}</>}>
      <div className="space-y-4 text-sm">
        <ErrorBox error={info.error ?? preview.error ?? save.error ?? remove.error ?? match.error} />
        {info.data?.missing && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800">Falta ejecutar <b>sql/{info.data.missing}</b> en la base de datos.</p>}
        <p className="text-slate-600">En Unify entra a <b>Reportes › Facturación</b>, elige las fechas y pulsa <b>Descargar Archivo Excel</b>. Luego súbelo aquí. Si repites fechas, no se duplican.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Empresa *"><Select value={issuer} disabled={busy} onChange={(e) => { setIssuer(e.target.value); reset() }}>
            <option value="">— Elegir —</option>{info.data?.issuers.map((i) => <option key={i.issuer_id} value={i.issuer_id}>{i.name}</option>)}</Select></Field>
          <Field label="Excel de Unify *"><input type="file" accept=".xls,.xlsx" disabled={busy} key={file ? 'con' : 'sin'} onChange={(e) => { if (e.target.files?.[0]) setFile(e.target.files[0]); reset() }}
            className={`w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 ${file ? 'hidden' : ''}`} />
            {file && <span className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><FileSpreadsheet size={15} className="shrink-0" /><span className="min-w-0 truncate">{file.name}</span>
              <button type="button" disabled={busy} className="ml-auto shrink-0 text-xs text-brand-700 underline" onClick={() => { setFile(null); reset() }}>Cambiar</button></span>}</Field>
        </div>
        {company && <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>RUC {company.ruc} · {company.count ? `Ya importados: ${n(company.count)}, del ${fmtDate(company.date_from!)} al ${fmtDate(company.date_to!)}` : 'Aún no tiene comprobantes importados'}</span>
          {company.count > 0 && can([UI.comprobantes], 'delete') && <button type="button" disabled={busy} className="inline-flex items-center gap-1 text-red-600 hover:underline max-sm:py-2" onClick={() => setRemoving(true)}><Trash2 size={12} /> Quitar lo importado</button>}</p>}
        {info.data && !info.data.missing && info.data.issuers.some((i) => i.count > 0) && !p && <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3">
          <p className="min-w-0 flex-1 basis-52 text-xs text-slate-600"><b>{plural(info.data.linked)}</b> {info.data.linked === 1 ? 'corresponde' : 'corresponden'} a un contrato o venta. Se cruzan solos al importar; vuelve a hacerlo si después cargas contratos.</p>
          <Button variant="secondary" disabled={busy} onClick={() => match.mutate()}><Link2 size={15} /> {match.isPending ? 'Cruzando…' : 'Cruzar con contratos'}</Button></div>}
        {p && <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="font-medium">El Excel trae {plural(p.total)}, del {fmtDate(p.date_from)} al {fmtDate(p.date_to)}, por {money(p.amount)}.</p>
          <p className="text-xs text-slate-600">{n(p.new)} nuevos · {n(p.existing)} ya importados · {Object.entries(p.kinds).map(([k, v]) => `${KIND_LABEL[k as ExternalDoc['kind']]}: ${n(v)}`).join(' · ')}</p>
          <p className="text-xs text-slate-600">Puntos de venta: {Object.entries(p.points).map(([k, v]) => `${k} (${n(v)})`).join(', ')}</p>
          <p className="text-xs text-slate-600">Último número: {Object.entries(p.last).map(([k, v]) => `${k}-${v}`).join(', ')}</p>
          <p className="text-xs text-amber-800">El Excel no dice de qué empresa es. Confirma que es de esta empresa: <b>{company?.name}</b></p>
        </div>}
      </div>
      <ConfirmDialog open={removing} busy={remove.isPending} onCancel={() => setRemoving(false)} onConfirm={() => remove.mutate()}
        message={`Se quitarán de aquí ${plural(company?.count ?? 0)} importados de ${company?.name ?? ''}. En Unify y en SUNAT no cambia nada; puedes volver a importarlos con el Excel.`} />
    </Modal>
  )
}
