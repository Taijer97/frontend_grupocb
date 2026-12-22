import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import PrintFrame from '../components/PrintFrame'
import { ErrorBox } from '../components/ui'
import { api } from '../lib/api'
import { COMPANY } from '../lib/company'
import { amountInWords } from '../lib/numberWords'
import type { ApiResponse, Credit } from '../lib/types'
import { useLightTheme } from './CreditReport'
import Watermark from '../components/Watermark'

/*
 * Carta de no adeudo: constancia de que el socio canceló por completo un crédito. Solo para créditos cancelados
 * (status PAID); un crédito refinanciado no se pagó, su saldo pasó a otro crédito.
 */

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const longDate = (d: Date) => `${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`
const isoDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`)
const sol = (v: string | number) => `S/ ${Number(v).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Ciudad de la tienda («TIENDA CB - PUCALLPA» → «Pucallpa»); Pucallpa si no se sabe. */
function city(store: string | null | undefined) {
  const c = store?.split(' - ').pop()?.trim()
  if (!c || c === store) return 'Pucallpa'
  return c.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase())
}

/** Fecha en que se canceló: el último pago; si no hubo pagos (pagado al contado con la inicial), la del crédito. */
function paidOff(c: Credit) {
  const last = c.payments.reduce<string | null>((m, p) => (!m || p.date > m ? p.date : m), null)
  return isoDate(last ?? c.date)
}

export default function CreditNoDebtLetter() {
  useLightTheme()
  const { id } = useParams()
  const navigate = useNavigate()
  const [today] = useState(() => new Date())
  const q = useQuery({ queryKey: ['credit', Number(id)], queryFn: () => api<ApiResponse<Credit>>(`/credits/${id}`).then((r) => r.data) })
  const c = q.data

  useEffect(() => {
    if (!c) return
    const prev = document.title
    document.title = `carta-no-adeudo-${c.contract}` // nombre sugerido al guardar como PDF
    return () => { document.title = prev }
  }, [c])

  const notPaid = c && c.status !== 'PAID'
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 print:bg-white">
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/creditos'))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowLeft size={16} /> Volver
          </button>
          <span className="hidden flex-1 text-sm text-slate-500 sm:block">Carta de no adeudo del crédito cancelado.</span>
          <button type="button" onClick={() => window.print()} disabled={!c || !!notPaid}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
            <Printer size={16} /> <span className="sm:hidden">Imprimir / PDF</span><span className="hidden sm:inline">Imprimir o guardar PDF</span>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[210mm] p-3 sm:p-6 print:max-w-none print:p-0">
        <ErrorBox error={q.error} />
        {notPaid && <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">La carta de no adeudo se emite cuando el crédito está cancelado. Este crédito {c.status === 'REFINANCED' ? 'fue refinanciado: su saldo pasó a otro crédito' : `aún tiene un saldo de ${sol(c.debt)}`}.</p>}
        {!c ? <p className="p-8 text-center text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : !notPaid && (
          <PrintFrame top="18mm" bottom="18mm" side="22mm">
            <article className="report relative rounded-lg bg-white px-5 py-6 text-[13px] leading-relaxed shadow-card sm:px-12 sm:py-10 print:rounded-none print:p-0 print:shadow-none">
              <Watermark page />
              <Letter c={c} today={today} />
            </article>
          </PrintFrame>
        )}
      </div>
    </div>
  )
}

function Letter({ c, today }: { c: Credit; today: Date }) {
  const products = c.lines.filter((l) => !l.refinanced_credit_id).map((l) => l.description).filter(Boolean)
  return (
    <>
      <header className="flex items-center gap-4 border-b-2 border-brand-700 pb-3">
        <img src="/logo-cb.jpg" alt={COMPANY.name} className="h-14 w-auto" />
        <div className="min-w-0">
          <div className="text-[15px] font-bold uppercase">{COMPANY.name}</div>
          <div className="text-[10.5px] text-slate-600">{COMPANY.address}</div>
          <div className="text-[10.5px] text-slate-600">{COMPANY.phones.join(' – ')} · {COMPANY.email}</div>
        </div>
      </header>

      <p className="mt-6 text-right">{city(c.store_name)}, {longDate(today)}</p>

      <h1 className="mt-8 text-center text-[18px] font-bold tracking-wide underline underline-offset-4">CARTA DE NO ADEUDO</h1>
      <p className="mt-1 text-center text-[12px] text-slate-600">Contrato N° {c.contract}</p>

      <p className="mt-8 text-justify">
        La <b>{COMPANY.name}</b> hace constar que el(la) socio(a) <b className="uppercase">{c.cus_name}</b>
        {c.cus_idn ? <>, identificado(a) con DNI N° <b>{c.cus_idn}</b></> : null}
        {c.cus_codmod ? <>, código modular N° <b>{c.cus_codmod}</b></> : null}, ha <b>cancelado en su totalidad</b> el
        crédito que se detalla a continuación, por lo que <b>no mantiene deuda pendiente</b> con nuestra institución
        por dicho crédito.
      </p>

      <table className="mt-6 w-full border-collapse text-[12.5px]">
        <tbody>
          <Row label="Contrato">{c.contract}{c.store_name ? ` · ${c.store_name}` : ''}</Row>
          <Row label="Fecha del crédito">{longDate(isoDate(c.date))}</Row>
          {products.length > 0 && <Row label={products.length === 1 ? 'Producto' : 'Productos'}>{products.join('; ')}</Row>}
          <Row label="Monto del crédito">{sol(c.amount)} ({amountInWords(c.amount)})</Row>
          <Row label="Número de cuotas">{c.num_installments ?? c.installments.length}{c.agreement ? ` · Convenio ${c.agreement}` : ''}</Row>
          <Row label="Fecha de cancelación">{longDate(paidOff(c))}</Row>
          <Row label="Saldo pendiente"><b>{sol(0)}</b></Row>
        </tbody>
      </table>

      <p className="mt-6 text-justify">Se expide la presente a solicitud del(de la) interesado(a), para los fines que estime convenientes.</p>

      <p className="mt-6">Atentamente,</p>

      <div className="avoid-break mt-24 flex justify-center">
        <div className="w-72 border-t border-slate-800 pt-1 text-center text-[12px]">
          <div className="font-bold">{COMPANY.name}</div>
        </div>
      </div>
    </>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <tr className="border-b border-slate-200 align-top">
      <th className="w-32 py-1.5 pr-3 sm:w-44 print:w-44 text-left font-semibold text-slate-600">{label}</th>
      <td className="py-1.5">{children}</td>
    </tr>
  )
}
