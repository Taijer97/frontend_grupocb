import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ErrorBox } from '../components/ui'
import { api } from '../lib/api'
import { COMPANY } from '../lib/company'
import { amountInWords } from '../lib/numberWords'
import { useLightTheme } from './CreditReport'
import type { Statement } from './Commissions'
import Watermark from '../components/Watermark'

/*
 * Constancia de pago de comisiones: hoja A4 para entregar al colaborador cuando se le paga,
 * con el detalle de sus créditos del periodo, el total en letras y las firmas de entrega y recepción.
 */

const sol = (v: string | number) => `S/ ${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const d = (iso: string) => { const [y, m, dd] = iso.slice(0, 10).split('-'); return `${dd}/${m}/${y}` }
const pct = (r: string) => `${(Number(r) * 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`
const stamp = (dt: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  const h = dt.getHours()
  return `${p(dt.getDate())}/${p(dt.getMonth() + 1)}/${dt.getFullYear()} ${p(h % 12 || 12)}:${p(dt.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`
}

export default function CommissionSlip() {
  useLightTheme()
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const start = params.get('startDate') ?? ''
  const end = params.get('endDate') ?? ''
  const [printedAt] = useState(() => new Date())
  const q = useQuery({
    queryKey: ['icm-statement', Number(id), start, end],
    queryFn: () => api<Statement>(`/icm/workers/${id}/statement`, { query: { startDate: start, endDate: end } }),
  })
  const s = q.data

  useEffect(() => {
    if (!s) return
    const prev = document.title
    document.title = `comisiones-${s.worker.name.toLowerCase().replace(/[^a-z0-9ñáéíóú]+/gi, '-')}-${start}-${end}`
    return () => { document.title = prev }
  }, [s, start, end])

  const rates = s ? [...new Set(s.items.map((i) => pct(i.rate)))] : []
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 print:bg-white">
      {/* Margen de página 0 para que el navegador no imprima su encabezado y pie; los márgenes los ponen la hoja
          y las filas espaciadoras de la tabla, que se repiten en cada página. */}
      <style>{'@media print { @page { size: A4; margin: 0 } .slip-sheet { padding: 0 12mm !important } }'}</style>
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(`/comisiones?participantId=${id}&startDate=${start}&endDate=${end}`))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowLeft size={16} /> Volver
          </button>
          <span className="hidden flex-1 text-sm text-slate-500 sm:block">Constancia para entregar al colaborador al pagarle sus comisiones.</span>
          <button type="button" onClick={() => window.print()} disabled={!s}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
            <Printer size={16} /> <span className="sm:hidden">Imprimir / PDF</span><span className="hidden sm:inline">Imprimir o guardar PDF</span>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[210mm] p-3 sm:p-6 print:max-w-none print:p-0">
        <ErrorBox error={q.error} />
        {!s ? <p className="p-8 text-center text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : (
          <article className="report relative slip-sheet rounded-lg bg-white px-3 py-5 text-[11.5px] sm:px-6 sm:py-6 print:px-6 print:py-6 leading-snug shadow-card print:rounded-none print:shadow-none">
            <Watermark page />
            <div className="hidden h-[12mm] print:block" />
            <header className="grid grid-cols-[auto_1fr] items-center gap-3 border-b-2 sm:grid-cols-[auto_1fr_auto] sm:gap-4 print:grid-cols-[auto_1fr_auto] print:gap-4 border-slate-800 pb-3">
              <img src="/logo-cb.jpg" alt="Cooperativa de Servicios Múltiples CB" className="h-14 w-auto" />
              <div>
                <div className="text-[15px] font-bold uppercase">{COMPANY.name}</div>
                <div className="text-[10px] text-slate-600">{COMPANY.address}</div>
                <div className="text-[10px] text-slate-600">{COMPANY.phones.join(' – ')} · {COMPANY.email}</div>
              </div>
              <div className="rounded border border-slate-800 px-3 py-1.5 text-center max-sm:col-span-2 max-sm:flex max-sm:items-baseline max-sm:justify-center max-sm:gap-2">
                <div className="text-[10px] font-semibold text-slate-600 uppercase">Periodo</div>
                <div className="font-bold whitespace-nowrap">{d(s.start)} – {d(s.end)}</div>
              </div>
            </header>

            <h1 className="mt-4 text-center text-[17px] font-bold tracking-wide">CONSTANCIA DE PAGO DE COMISIONES</h1>

            <section className="avoid-break mt-4 grid gap-x-8 gap-y-1 rounded border border-slate-300 px-3 py-3 sm:grid-cols-2 sm:px-4 print:grid-cols-2 print:px-4">
              <Field label="Colaborador" value={<span className="uppercase">{s.worker.name}</span>} />
              <Field label="DNI" value={s.worker.document || '—'} />
              <Field label="Créditos colocados" value={String(s.items.length)} />
              <Field label="% de comisión" value={rates.join(' / ') || '—'} />
              <Field label="Monto colocado" value={sol(s.total_amount)} />
              <Field label="Monto comisionable" value={sol(s.total_commissionable)} />
            </section>

            <div className="mt-1 -mx-3 overflow-x-auto px-3 sm:mx-0 sm:mt-4 sm:px-0 print:mx-0 print:mt-4 print:overflow-visible print:px-0">
            {/* en celular se ven fecha, cliente (con contrato y convenio), base, % y comisión; la hoja impresa lleva todo */}
            <table className="w-full border-collapse text-[10.5px]">
              <thead>
                <tr className="hidden print:table-row"><th colSpan={10} className="h-[10mm] p-0" /></tr>
                <tr className="bg-slate-100 text-left text-[9.5px] uppercase">
                  {['Nº', 'Fecha', 'Contrato', 'Cliente', 'Convenio'].map((h) => <th key={h} className={`border border-slate-300 px-1.5 py-1 ${['Nº', 'Contrato', 'Convenio'].includes(h) ? 'not-print:max-sm:hidden' : ''}`}>{h}</th>)}
                  {['Monto', 'Refinanc.', 'Comisionable', '%', 'Comisión'].map((h) => <th key={h} className={`border border-slate-300 px-1.5 py-1 text-right ${['Monto', 'Refinanc.'].includes(h) ? 'not-print:max-sm:hidden' : ''}`}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {s.items.map((i) => (
                  <tr key={i.credit_id}>
                    <td className="border border-slate-300 px-1.5 py-0.5 text-center not-print:max-sm:hidden">{i.no}</td>
                    <td className="border border-slate-300 px-1.5 py-0.5 whitespace-nowrap">{d(i.transaction_date)}</td>
                    <td className="border border-slate-300 px-1.5 py-0.5 whitespace-nowrap not-print:max-sm:hidden">{i.contract}</td>
                    <td className="border border-slate-300 px-1.5 py-0.5">{i.customer_name}
                      <span className="block text-[9.5px] text-slate-500 sm:hidden print:hidden">
                        <span className="whitespace-nowrap">{i.contract}</span>{i.agreement ? ` · ${i.agreement}` : ''}{Number(i.non_commissionable) ? ` · refinanc. ${sol(i.non_commissionable)}` : ''}
                      </span>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-0.5 not-print:max-sm:hidden">{i.agreement ?? '—'}</td>
                    <td className="border border-slate-300 px-1.5 py-0.5 text-right whitespace-nowrap tabular-nums not-print:max-sm:hidden">{sol(i.transaction_amount)}</td>
                    <td className="border border-slate-300 px-1.5 py-0.5 text-right whitespace-nowrap tabular-nums not-print:max-sm:hidden">{Number(i.non_commissionable) ? sol(i.non_commissionable) : '—'}</td>
                    <td className="border border-slate-300 px-1.5 py-0.5 text-right whitespace-nowrap tabular-nums">{sol(i.commissionable)}</td>
                    <td className="border border-slate-300 px-1.5 py-0.5 text-right tabular-nums">{pct(i.rate)}</td>
                    <td className="border border-slate-300 px-1.5 py-0.5 text-right font-semibold whitespace-nowrap tabular-nums">{sol(i.commission)}</td>
                  </tr>
                ))}
                {s.items.length === 0 && <tr><td colSpan={10} className="border border-slate-300 px-2 py-4 text-center text-slate-500">Sin créditos en el periodo.</td></tr>}
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={5} className="border border-slate-300 px-1.5 py-1 text-right not-print:max-sm:hidden">TOTALES</td>
                  <td colSpan={2} className="border border-slate-300 px-1.5 py-1 text-right sm:hidden print:hidden">TOTALES</td>
                  <td className="border border-slate-300 px-1.5 py-1 text-right whitespace-nowrap tabular-nums not-print:max-sm:hidden">{sol(s.total_amount)}</td>
                  <td className="border border-slate-300 px-1.5 py-1 text-right whitespace-nowrap tabular-nums not-print:max-sm:hidden">{sol(s.total_non_commissionable)}</td>
                  <td className="border border-slate-300 px-1.5 py-1 text-right whitespace-nowrap tabular-nums">{sol(s.total_commissionable)}</td>
                  <td className="border border-slate-300" />
                  <td className="border border-slate-300 px-1.5 py-1 text-right whitespace-nowrap tabular-nums">{sol(s.total_commission)}</td>
                </tr>
              </tbody>
              <tfoot><tr className="hidden print:table-row"><td colSpan={10} className="h-[12mm] p-0" /></tr></tfoot>
            </table>
            </div>

            <div className="avoid-break">
              <div className="mt-4 rounded border-2 border-slate-800 px-4 py-2.5">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[12px] font-bold uppercase">Total comisión a pagar</span>
                  <span className="text-[16px] font-bold tabular-nums">{sol(s.total_commission)}</span>
                </div>
                <div className="mt-0.5 text-[10.5px]">Son: {amountInWords(s.total_commission, 'SOLES')}</div>
              </div>
              <p className="mt-3 text-[10px] text-slate-600">
                La comisión se calcula sobre el monto comisionable de cada crédito: el monto del crédito menos la deuda refinanciada de créditos anteriores.
              </p>

              <div className="mt-16 grid grid-cols-2 gap-6 text-center sm:gap-16 print:gap-16 text-[10.5px]">
                <div><div className="border-t border-slate-800 pt-1 font-semibold">Entregué conforme</div><div className="uppercase">{COMPANY.name}</div></div>
                <div><div className="border-t border-slate-800 pt-1 font-semibold">Recibí conforme</div>
                  <div className="uppercase">{s.worker.name}</div><div>DNI: {s.worker.document || '________________'}</div></div>
              </div>
              <footer className="mt-8 text-[9.5px] text-slate-500">Emitido el {stamp(printedAt)}</footer>
            </div>
          </article>
        )}
      </div>
    </div>
  )
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex gap-2"><span className="w-36 shrink-0 font-semibold text-slate-600">{label}:</span><span className="font-medium">{value}</span></div>
}
