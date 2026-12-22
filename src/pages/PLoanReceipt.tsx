import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ErrorBox } from '../components/ui'
import { api } from '../lib/api'
import { COMPANY } from '../lib/company'
import { amountInWords } from '../lib/numberWords'
import type { ApiResponse } from '../lib/types'
import { useLightTheme } from './CreditReport'
import type { PLoanRow } from './PLoans'
import Watermark from '../components/Watermark'

/*
 * Recibo de egreso del préstamo personal (el desembolso al socio): en una hoja A4 va el original para el socio y,
 * debajo, la copia para el registro, separadas por una línea de corte. Mismo contenido que el del sistema anterior.
 */

interface Loan extends PLoanRow {
  interest_rate: string; interest_type: string | null; approver_name: string | null
  deposit_bank: string | null; deposit_account: string | null
}

const sol = (v: string | number) => `S/. ${Number(v).toFixed(2)}`
const dateTime = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  const h = d.getHours()
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(h % 12 || 12)}:${p(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`
}

export default function PLoanReceipt() {
  useLightTheme()
  const { id } = useParams()
  const navigate = useNavigate()
  const [printedAt] = useState(() => new Date().toISOString())
  const q = useQuery({ queryKey: ['ploans', 'detail', Number(id)], queryFn: () => api<ApiResponse<Loan>>(`/ploans/${id}`).then((r) => r.data) })
  const l = q.data

  useEffect(() => {
    if (!l?.code) return
    const prev = document.title
    document.title = `recibo-egreso-${l.code}` // nombre sugerido al guardar como PDF
    return () => { document.title = prev }
  }, [l?.code])

  const notApproved = l && !l.code
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 print:bg-white">
      {/* Sin margen de página el navegador no tiene dónde poner su encabezado y pie (fecha, título, dirección web,
          número de página); el margen lo da el propio recibo. Solo en esta pantalla. */}
      <style>{'@media print { @page { size: A4; margin: 0 } .receipt-sheet { padding: 10mm 12mm !important } }'}</style>
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(`/prestamos?ver=${id}`))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowLeft size={16} /> Volver
          </button>
          <span className="hidden flex-1 text-sm text-slate-500 sm:block">Original para el socio y copia para el registro, en una sola hoja.</span>
          <button type="button" onClick={() => window.print()} disabled={!l || !!notApproved}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
            <Printer size={16} /> <span className="sm:hidden">Imprimir / PDF</span><span className="hidden sm:inline">Imprimir o guardar PDF</span>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[210mm] p-3 sm:p-6 print:max-w-none print:p-0">
        <ErrorBox error={q.error} />
        {notApproved && <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">El recibo de egreso se emite cuando el préstamo está aprobado (tiene código).</p>}
        {!l ? <p className="p-8 text-center text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : !notApproved && (
          <article className="report receipt-sheet rounded-lg bg-white p-4 shadow-card sm:p-6 print:rounded-none print:p-0 print:shadow-none">
            <Receipt l={l} />
            <div className="my-4 flex items-center gap-2 text-[10px] text-slate-400 print:my-[6mm]" aria-hidden>
              <span className="flex-1 border-t border-dashed border-slate-400" /> ✂ cortar aquí <span className="flex-1 border-t border-dashed border-slate-400" />
            </div>
            <Receipt l={l} copy />
            <footer className="mt-6 flex justify-between text-[10.5px] text-slate-600">
              <span><b>Fecha y hora:</b> {dateTime(printedAt)}</span><span>Página 1 de 1</span>
            </footer>
          </article>
        )}
      </div>
    </div>
  )
}

function Receipt({ l, copy }: { l: Loan; copy?: boolean }) {
  const concept = `PRÉSTAMO CON EL ${Number(l.interest_rate).toFixed(2)}% (Interés ${l.interest_type || 'Simple'})`
  return (
    <section className="avoid-break relative border border-slate-500 px-3 pt-3 pb-4 text-[12px] leading-snug sm:px-5 print:px-5">
      <Watermark size="34%" />
      <header className="grid grid-cols-[auto_1fr] items-start gap-3 sm:grid-cols-[auto_1fr_auto] print:grid-cols-[auto_1fr_auto]">
        <img src="/logo-cb.jpg" alt="Cooperativa de Servicios Múltiples CB" className="h-12 w-auto" />
        <div className="text-center max-sm:text-left">
          <div className="text-[16px] font-bold uppercase">{COMPANY.name.replace(/ CB$/, '')}</div>
          <div className="mt-1 text-[12.5px]">Servicio de Crédito y Comercialización de Productos en Líneas</div>
          <div className="mt-0.5 text-[9.5px] text-slate-600">{COMPANY.phones.join(' – ')} · {COMPANY.email}</div>
          <div className="text-[9.5px] text-slate-600">{COMPANY.address}</div>
        </div>
        <div className="text-right text-[12px] font-bold max-sm:col-span-2 max-sm:flex max-sm:flex-wrap max-sm:gap-x-3 max-sm:text-left">
          <div className="text-red-700">N° {l.code}</div>
          <div>Convenio: {l.agreement ?? '—'}</div>
          {copy && <div className="mt-1 text-red-700">[COPIA]</div>}
        </div>
      </header>

      <h1 className="mt-2 text-[19px] font-bold text-slate-800">RECIBO DE EGRESO</h1>

      <div className="mt-2 grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto] print:grid-cols-[1fr_auto]">
        <div className="space-y-1.5">
          <Row label="Hemos recibido"><b className="uppercase">{COMPANY.name.replace(/ CB$/, '')}</b></Row>
          <Row label="La suma de:">{sol(l.granted_amount)} ({amountInWords(l.granted_amount)})</Row>
          <Row label="Por concepto">{concept}</Row>
          <Row label="Fecha:">{dateTime(l.approval_date)}</Row>
          <Row label="V° B°:"><span className="uppercase">{l.approver_name ?? '—'}</span></Row>
          <Row label="Efectivo:">{sol(l.granted_amount)} ({amountInWords(l.granted_amount)})</Row>
          <Row label="N° de Cuotas:">{l.installment_count}</Row>
          <Row label="Monto por">{sol(l.total_amount)} ({amountInWords(l.total_amount)})</Row>
          <Row label="Banco:">{l.deposit_bank ?? '—'}</Row>
          <Row label="N° de Cuenta:">{l.deposit_account ?? '—'}</Row>
        </div>
        <div className="flex w-full flex-col items-center justify-end pt-6 text-center sm:w-64 sm:pt-0 sm:pb-10 print:w-64 print:pt-0 print:pb-10">
          <div className="w-full border-t border-slate-800 pt-0.5">Recibí Conforme</div>
          <div className="uppercase">Nombre: {l.customer_name ?? '—'}</div>
          <div>R.U.C. / D.N.I.: {l.doc_number ?? '—'}</div>
        </div>
      </div>
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex gap-2"><span className="w-28 shrink-0 font-bold">{label}</span><span>{children}</span></div>
}
