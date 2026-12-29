import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ErrorBox } from '../components/ui'
import { KIND_LABEL, useEDoc, useExternal, type EDoc, type ExternalDoc } from '../lib/edocs'
import { fmtDate } from '../lib/format'
import { useLightTheme } from './CreditReport'

/** Representación impresa de la boleta o factura electrónica, en A4 o en ticket de 80 mm. */
const n2 = (v: string | number) => Number(v).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const TITLE = { '01': 'FACTURA ELECTRÓNICA', '03': 'BOLETA DE VENTA ELECTRÓNICA', '07': 'NOTA DE CRÉDITO ELECTRÓNICA', '08': 'NOTA DE DÉBITO ELECTRÓNICA' }
const DOC: Record<string, string> = { '0': '', '1': 'DNI', '4': 'Carné de extranjería', '6': 'RUC', '7': 'Pasaporte' }

/** Lo que se imprime. De uno importado no se conocen la hora, la cantidad, el precio unitario ni el valor resumen: no se muestran. */
type Doc = Pick<EDoc, 'issuer_name' | 'issuer_ruc' | 'trade_name' | 'fiscal_address' | 'label' | 'client_doc' | 'client_name' | 'client_address' | 'taxable' | 'exempt' | 'igv' | 'total' | 'in_words' | 'qr_svg' | 'logo'>
  & { kind: EDoc['kind']; client_doc_type: string; address: string | null; when: string; payment: string; ref: string | null; reason: string; digest: string | null; amazon: boolean
    status: EDoc['status'] | null; test: boolean; items: { description: string; quantity: number | null; price: string | null; total: string }[] }

const own = (d: EDoc): Doc => ({ ...d, when: `${fmtDate(d.issued_at)} ${d.issued_at.slice(11, 16)}`, payment: d.kind !== '01' ? '' : !d.installments.length ? 'Contado'
  : `Crédito · pendiente de pago S/ ${n2(d.installments.reduce((s, q) => s + Math.round(Number(q.amount) * 100), 0) / 100)}\n${d.installments.map((q) => `Cuota ${q.num}: S/ ${n2(q.amount)} · vence ${fmtDate(q.date)}`).join('\n')}`, ref: d.note && `${KIND_LABEL[d.note.ref_kind]} ${d.note.ref_label} del ${fmtDate(d.note.ref_date)}`, reason: d.note ? `${d.note.code_label}. ${d.note.reason}` : '', amazon: d.igv_mode === 'EXONERADO', test: d.environment === 'BETA' })
const imported = (d: ExternalDoc): Doc => ({ ...d, when: fmtDate(d.issue_date), payment: '', reason: '', client_address: null, address: d.fiscal_address, digest: null, amazon: false, status: null, test: false,
  client_doc: d.client_doc === '-' ? '' : d.client_doc, items: [{ description: d.description || 'Según detalle de la venta', quantity: null, price: null, total: d.total }] })

export default function EDocPrint({ external = false }: { external?: boolean }) {
  useLightTheme()
  const { id } = useParams()
  const navigate = useNavigate()
  const [size, setSize] = useState<'a4' | 'ticket'>(() => (localStorage.getItem('gnsis.edoc-size') === 'ticket' ? 'ticket' : 'a4'))
  const mine = useEDoc(external ? null : Number(id))
  const other = useExternal(Number(id), external)
  const q = external ? other : mine
  const d = other.data ? imported(other.data) : mine.data ? own(mine.data) : undefined
  const file = d && `${d.issuer_ruc}-${d.kind}-${d.label}`
  useEffect(() => {
    if (!file) return
    const prev = document.title
    document.title = file
    return () => { document.title = prev }
  }, [file])
  const choose = (s: 'a4' | 'ticket') => { setSize(s); localStorage.setItem('gnsis.edoc-size', s) }
  const ticket = size === 'ticket'
  const invalid = d && (d.status === 'RECHAZADO' || d.status === 'ERROR')
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 print:min-h-0 print:bg-white">
      <style>{ticket ? '@media print { @page { size: 80mm 297mm; margin: 0 } .edoc-sheet { padding: 3mm 4mm !important } }'
        : '@media print { @page { size: A4; margin: 0 } .edoc-sheet { padding: 12mm !important } }'}</style>
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/emision/comprobantes'))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100"><ArrowLeft size={16} /> Volver</button>
          <div className="ml-auto flex rounded-lg border border-slate-300 p-0.5 text-sm" role="group" aria-label="Tamaño">
            {(['a4', 'ticket'] as const).map((s) => <button key={s} type="button" aria-pressed={size === s} onClick={() => choose(s)}
              className={`rounded-md px-2.5 py-1 ${size === s ? 'bg-brand-600 text-white' : 'text-slate-600'}`}>{s === 'a4' ? 'A4' : 'Ticket'}</button>)}
          </div>
          <button type="button" onClick={() => window.print()} disabled={!d || !!invalid}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"><Printer size={16} /> Imprimir</button>
        </div>
      </div>
      <div className={`mx-auto p-3 sm:p-6 print:max-w-none print:p-0 ${ticket ? 'max-w-[calc(80mm+3rem)]' : 'max-w-[210mm]'}`}>
        <ErrorBox error={q.error} />
        {invalid && <p className="no-print mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">SUNAT no aceptó este comprobante: no se debe entregar al cliente.</p>}
        {mine.data?.void_status === 'ACEPTADO' && <p className="no-print mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">Este comprobante está dado de baja: no se debe entregar al cliente.</p>}
        {d?.status === 'PENDIENTE' && <p className="no-print mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">SUNAT todavía no respondió por este comprobante.</p>}
        {!d ? <p className="p-8 text-center text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : (
          <article className={`edoc-sheet relative rounded-lg bg-white shadow-card print:rounded-none print:shadow-none ${ticket ? 'p-3 text-[11px]' : 'p-4 text-[12px] sm:p-8'} leading-snug`}>
            {d.test && <p className="mb-2 border-2 border-red-700 p-1 text-center font-bold text-red-700">PRUEBA · SIN VALOR LEGAL</p>}
            {ticket ? <Ticket d={d} /> : <A4 d={d} />}
          </article>
        )}
      </div>
    </div>
  )
}

/** Logo de la empresa que emite, si subió uno en Configuración. */
const Logo = ({ d, className }: { d: Doc; className: string }) => (d.logo ? <img src={d.logo} alt="" className={`object-contain ${className}`} /> : null)

function Issuer({ d }: { d: Doc }) {
  return <>
    <div className="font-bold">{d.issuer_name}</div>
    {d.trade_name && <div>{d.trade_name}</div>}
    {d.fiscal_address && <div>{d.fiscal_address}</div>}
    {d.address && d.address !== d.fiscal_address && <div>Establecimiento: {d.address}</div>}
  </>
}

function Client({ d }: { d: Doc }) {
  const rows: [string, string][] = [['Cliente', d.client_name], [DOC[d.client_doc_type], d.client_doc_type === '0' ? '' : d.client_doc], ['Dirección', d.client_address ?? ''],
    ['Fecha de emisión', d.when], ['Moneda', 'Soles'], ['Forma de pago', d.payment], ['Documento que modifica', d.ref ?? ''], ['Motivo', d.reason]]
  return <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="font-semibold">{k}:</dt><dd className="whitespace-pre-line">{v}</dd></div>)}</dl>
}

function Totals({ d }: { d: Doc }) {
  const rows: [string, string][] = [...(Number(d.taxable) ? [['Op. gravada', d.taxable] as [string, string]] : []), ...(Number(d.exempt) ? [['Op. exonerada', d.exempt] as [string, string]] : []),
    [Number(d.taxable) ? 'IGV (18 %)' : 'IGV', d.igv]]
  return <dl className="space-y-0.5 tabular-nums">
    {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-6"><dt>{k}</dt><dd>S/ {n2(v)}</dd></div>)}
    <div className="flex justify-between gap-6 border-t border-slate-800 pt-0.5 text-[1.15em] font-bold"><dt>TOTAL</dt><dd>S/ {n2(d.total)}</dd></div>
  </dl>
}

function Foot({ d }: { d: Doc }) {
  return <>
    {d.amazon && <p>BIENES TRANSFERIDOS EN LA AMAZONÍA REGIÓN SELVA PARA SER CONSUMIDOS EN LA MISMA</p>}
    {d.digest && <p className="break-all">Valor resumen: {d.digest}</p>}
    <p>Representación impresa de la {TITLE[d.kind].toLowerCase()}.</p>
  </>
}

/** El SVG lo genera el servidor a partir de datos propios (solo un trazo). */
const Qr = ({ d, className }: { d: Doc; className: string }) => <div className={className} role="img" aria-label="Código QR" dangerouslySetInnerHTML={{ __html: d.qr_svg }} />

function A4({ d }: { d: Doc }) {
  const units = d.items.some((i) => i.quantity !== null)
  return <>
    <header className="flex flex-wrap items-start justify-between gap-4 sm:flex-nowrap print:flex-nowrap">
      <div className="flex min-w-0 items-start gap-4"><Logo d={d} className="max-h-[22mm] max-w-[45mm] shrink-0 object-left-top max-sm:max-w-[30mm] print:max-w-[45mm]" /><div className="min-w-0"><Issuer d={d} /></div></div>
      <div className="w-full shrink-0 border-2 border-slate-800 p-3 text-center text-[14px] font-bold sm:w-72 print:w-72"><div>RUC {d.issuer_ruc}</div><div className="my-1">{TITLE[d.kind]}</div><div>{d.label}</div></div>
    </header>
    <div className="my-4 border-y border-slate-300 py-3"><Client d={d} /></div>
    <table className="w-full">
      <thead><tr className="border-b border-slate-800 text-left">{units && <th className="w-14 py-1">Cant.</th>}<th className="py-1">Descripción</th>{units && <th className="w-24 py-1 text-right">P. unit.</th>}<th className="w-24 py-1 text-right">Importe</th></tr></thead>
      <tbody>{d.items.map((i, k) => <tr key={k} className="avoid-break border-b border-slate-200 align-top">{units && <td className="py-1">{i.quantity}</td>}<td className="py-1 pr-2 whitespace-pre-line">{i.description}</td>{units && <td className="py-1 text-right tabular-nums">{n2(i.price ?? 0)}</td>}<td className="py-1 text-right tabular-nums">{n2(i.total)}</td></tr>)}</tbody>
    </table>
    <div className="avoid-break">
      <p className="mt-3 font-semibold">SON: {d.in_words}</p>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-3"><Qr d={d} className="w-28 shrink-0" /><div className="space-y-1 text-[10.5px] text-slate-700"><Foot d={d} /></div></div>
        <div className="w-60 max-sm:w-full print:w-60"><Totals d={d} /></div>
      </div>
    </div>
  </>
}

function Ticket({ d }: { d: Doc }) {
  const line = <div className="my-2 border-t border-dashed border-slate-700" />
  return <>
    <header className="text-center"><Logo d={d} className="mx-auto mb-2 max-h-[20mm] max-w-[55mm]" /><Issuer d={d} /><div>RUC {d.issuer_ruc}</div><div className="mt-2 font-bold">{TITLE[d.kind]}<br />{d.label}</div></header>
    {line}<Client d={d} />{line}
    {d.items.map((i, k) => <div key={k} className="avoid-break mb-1"><div className="whitespace-pre-line">{i.description}</div><div className="flex justify-between tabular-nums"><span>{i.quantity !== null && `${i.quantity} × ${n2(i.price ?? 0)}`}</span><span>{n2(i.total)}</span></div></div>)}
    {line}<Totals d={d} /><p className="mt-1">SON: {d.in_words}</p>
    <Qr d={d} className="mx-auto my-2 w-32" /><div className="space-y-1 text-center text-[10px]"><Foot d={d} /></div>
  </>
}
