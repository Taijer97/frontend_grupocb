import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ErrorBox } from '../components/ui'
import { useEDoc, type EDoc } from '../lib/edocs'
import { fmtDate } from '../lib/format'
import { useLightTheme } from './CreditReport'

/** Representación impresa de la boleta o factura electrónica, en A4 o en ticket de 80 mm. */
const n2 = (v: string | number) => Number(v).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const TITLE = { '01': 'FACTURA ELECTRÓNICA', '03': 'BOLETA DE VENTA ELECTRÓNICA' }
const DOC = { '0': '', '1': 'DNI', '6': 'RUC' }

export default function EDocPrint() {
  useLightTheme()
  const { id } = useParams()
  const navigate = useNavigate()
  const [size, setSize] = useState<'a4' | 'ticket'>(() => (localStorage.getItem('gnsis.edoc-size') === 'ticket' ? 'ticket' : 'a4'))
  const q = useEDoc(Number(id))
  const d = q.data
  useEffect(() => {
    if (!d) return
    const prev = document.title
    document.title = `${d.issuer_ruc}-${d.kind}-${d.label}`
    return () => { document.title = prev }
  }, [d])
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
        {d?.status === 'PENDIENTE' && <p className="no-print mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">SUNAT todavía no respondió por este comprobante.</p>}
        {!d ? <p className="p-8 text-center text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : (
          <article className={`edoc-sheet relative rounded-lg bg-white shadow-card print:rounded-none print:shadow-none ${ticket ? 'p-3 text-[11px]' : 'p-4 text-[12px] sm:p-8'} leading-snug`}>
            {d.environment === 'BETA' && <p className="mb-2 border-2 border-red-700 p-1 text-center font-bold text-red-700">PRUEBA · SIN VALOR LEGAL</p>}
            {ticket ? <Ticket d={d} /> : <A4 d={d} />}
          </article>
        )}
      </div>
    </div>
  )
}

function Issuer({ d }: { d: EDoc }) {
  return <>
    <div className="font-bold">{d.issuer_name}</div>
    {d.trade_name && <div>{d.trade_name}</div>}
    {d.fiscal_address && <div>{d.fiscal_address}</div>}
    {d.address !== d.fiscal_address && <div>Establecimiento: {d.address}</div>}
  </>
}

function Client({ d }: { d: EDoc }) {
  const rows: [string, string][] = [['Cliente', d.client_name], [DOC[d.client_doc_type], d.client_doc_type === '0' ? '' : d.client_doc], ['Dirección', d.client_address ?? ''],
    ['Fecha de emisión', `${fmtDate(d.issued_at)} ${d.issued_at.slice(11, 16)}`], ['Moneda', 'Soles'], ['Forma de pago', d.kind === '01' ? 'Contado' : '']]
  return <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="font-semibold">{k}:</dt><dd>{v}</dd></div>)}</dl>
}

function Totals({ d }: { d: EDoc }) {
  const rows: [string, string][] = d.igv_mode === 'GRAVADO' ? [['Op. gravada', d.taxable], ['IGV (18 %)', d.igv]] : [['Op. exonerada', d.exempt], ['IGV', d.igv]]
  return <dl className="space-y-0.5 tabular-nums">
    {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-6"><dt>{k}</dt><dd>S/ {n2(v)}</dd></div>)}
    <div className="flex justify-between gap-6 border-t border-slate-800 pt-0.5 text-[1.15em] font-bold"><dt>TOTAL</dt><dd>S/ {n2(d.total)}</dd></div>
  </dl>
}

function Foot({ d }: { d: EDoc }) {
  return <>
    {d.igv_mode === 'EXONERADO' && <p>BIENES TRANSFERIDOS EN LA AMAZONÍA REGIÓN SELVA PARA SER CONSUMIDOS EN LA MISMA</p>}
    <p className="break-all">Valor resumen: {d.digest}</p>
    <p>Representación impresa de la {TITLE[d.kind].toLowerCase()}.</p>
  </>
}

/** El SVG lo genera el servidor a partir de datos propios (solo un trazo). */
const Qr = ({ d, className }: { d: EDoc; className: string }) => <div className={className} role="img" aria-label="Código QR" dangerouslySetInnerHTML={{ __html: d.qr_svg }} />

function A4({ d }: { d: EDoc }) {
  return <>
    <header className="flex flex-wrap items-start justify-between gap-4 sm:flex-nowrap print:flex-nowrap">
      <div className="min-w-0"><Issuer d={d} /></div>
      <div className="w-full shrink-0 border-2 border-slate-800 p-3 text-center text-[14px] font-bold sm:w-72 print:w-72"><div>RUC {d.issuer_ruc}</div><div className="my-1">{TITLE[d.kind]}</div><div>{d.label}</div></div>
    </header>
    <div className="my-4 border-y border-slate-300 py-3"><Client d={d} /></div>
    <table className="w-full">
      <thead><tr className="border-b border-slate-800 text-left"><th className="w-14 py-1">Cant.</th><th className="py-1">Descripción</th><th className="w-24 py-1 text-right">P. unit.</th><th className="w-24 py-1 text-right">Importe</th></tr></thead>
      <tbody>{d.items.map((i, k) => <tr key={k} className="avoid-break border-b border-slate-200 align-top"><td className="py-1">{i.quantity}</td><td className="py-1 pr-2">{i.description}</td><td className="py-1 text-right tabular-nums">{n2(i.price)}</td><td className="py-1 text-right tabular-nums">{n2(i.total)}</td></tr>)}</tbody>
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

function Ticket({ d }: { d: EDoc }) {
  const line = <div className="my-2 border-t border-dashed border-slate-700" />
  return <>
    <header className="text-center"><Issuer d={d} /><div>RUC {d.issuer_ruc}</div><div className="mt-2 font-bold">{TITLE[d.kind]}<br />{d.label}</div></header>
    {line}<Client d={d} />{line}
    {d.items.map((i, k) => <div key={k} className="avoid-break mb-1"><div>{i.description}</div><div className="flex justify-between tabular-nums"><span>{i.quantity} × {n2(i.price)}</span><span>{n2(i.total)}</span></div></div>)}
    {line}<Totals d={d} /><p className="mt-1">SON: {d.in_words}</p>
    <Qr d={d} className="mx-auto my-2 w-32" /><div className="space-y-1 text-center text-[10px]"><Foot d={d} /></div>
  </>
}
