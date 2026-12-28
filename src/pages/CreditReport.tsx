import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ChevronDown, Mail, MapPin, Phone, Printer } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorBox } from '../components/ui'
import { api } from '../lib/api'
import { COMPANY } from '../lib/company'
import { fmtDate, money, MONTHS, isoDate } from '../lib/format'
import type { ApiResponse, Credit, Installment } from '../lib/types'
import PrintFrame from '../components/PrintFrame'
import Watermark from '../components/Watermark'

/*
 * Reporte de crédito para imprimir o guardar como PDF (Ctrl+P). Reemplaza al «Reporte de crédito» del
 * sistema anterior y agrega: estado del crédito, deuda vencida, avance, cronograma cuota por cuota con su
 * saldo, calendario con estados que se distinguen también en blanco y negro, y saldo después de cada pago.
 */

const FREQ: Record<string, string> = { M: 'Mensual', B: 'Quincenal', W: 'Semanal', D: 'Diaria' }
const CONDITION: Record<string, string> = { A: 'Activo', C: 'Cesante', U: 'Desconocida' }

type State = 'paid' | 'closed' | 'overdue' | 'partial' | 'pending' | 'refinanced'
const STATE: Record<State, { label: string; mark: string; cell: string; text: string }> = {
  paid: { label: 'Pagada', mark: '✓', cell: 'bg-emerald-50 text-emerald-800 border-emerald-300', text: 'text-emerald-700' },
  partial: { label: 'Pago parcial', mark: '◐', cell: 'bg-amber-50 text-amber-800 border-amber-300', text: 'text-amber-700' },
  overdue: { label: 'Vencida', mark: '!', cell: 'bg-red-50 text-red-800 border-red-300 font-semibold', text: 'text-red-700 font-semibold' },
  closed: { label: 'Cerrada sin pago completo', mark: '→', cell: 'bg-slate-100 text-slate-500 border-slate-300 line-through', text: 'text-slate-500' },
  pending: { label: 'Por vencer', mark: '', cell: 'bg-white text-slate-700 border-slate-300 border-dashed', text: 'text-slate-500' },
  refinanced: { label: 'Refinanciada', mark: '↻', cell: 'bg-sky-50 text-sky-800 border-sky-300', text: 'text-sky-700' },
}

const n = (v: string | number | null | undefined) => Number(v ?? 0)

/*
 * Colores del «Calendario de cuotas» (leyenda pedida por la cooperativa):
 * no pagado = negro tachado · pagado = azul · pagado parcialmente = amarillo · por vencer o pendiente = verde ·
 * descuento = monto en rojo con signo menos · cuota adicional = en cursiva (verde mientras está pendiente).
 * Las de un crédito refinanciado van aparte (su saldo pasó a otro).
 */
type CalState = 'unpaid' | 'paid' | 'partial' | 'pending' | 'refinanced'
const CAL: Record<CalState, { label: string; cell: string; amount: string }> = {
  unpaid: { label: 'No pagado', cell: 'bg-white text-black border-black', amount: 'line-through decoration-2' },
  paid: { label: 'Pagado', cell: 'bg-blue-50 text-blue-800 border-blue-300', amount: '' },
  partial: { label: 'Pagado parcialmente', cell: 'bg-yellow-100 text-yellow-900 border-yellow-400', amount: '' },
  pending: { label: 'Por vencer o pendiente', cell: 'bg-green-50 text-green-800 border-green-300', amount: '' },
  refinanced: { label: 'Refinanciada', cell: 'bg-slate-100 text-slate-600 border-slate-300', amount: '' },
}

function calStateOf(i: Installment, refinanced: boolean): CalState {
  const paid = n(i.paid_amount), disc = n(i.discounted_amount)
  if (n(i.debt) <= 0 && paid + disc + 0.005 >= n(i.amount)) return 'paid'
  if (refinanced && !i.closed) return 'refinanced'
  if (paid > 0) return 'partial'  // cobrado en parte (abierta o cerrada con el saldo a una adicional)
  if (i.closed || i.overdue) return 'unpaid'  // venció o se cerró sin cobrar nada
  return 'pending'
}

function stateOf(i: Installment, refinanced = false): State {
  const paid = n(i.paid_amount) + n(i.discounted_amount)
  if (i.closed) return paid + 0.005 >= n(i.amount) ? 'paid' : 'closed'
  if (n(i.debt) <= 0) return 'paid'
  if (refinanced) return 'refinanced'
  if (i.overdue) return 'overdue'
  return paid > 0 ? 'partial' : 'pending'
}

const longDate = (d: Date) =>
  d.toLocaleString('es-PE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function daysBetween(fromIso: string, to: Date) {
  const [y, m, d] = fromIso.slice(0, 10).split('-').map(Number)
  return Math.floor((to.getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000)
}

function lateness(days: number) {
  if (days < 31) return `${days} día${days === 1 ? '' : 's'}`
  const months = Math.floor(days / 30)
  return `${months} mes${months === 1 ? '' : 'es'} (${days} días)`
}

/** El reporte se imprime siempre en claro, aunque la app esté en tema oscuro. */
export function useLightTheme() {
  useEffect(() => {
    const root = document.documentElement
    const wasDark = root.classList.contains('dark')
    root.classList.remove('dark')
    root.dataset.paper = '' // la hoja se ve a tamaño real (ver index.css)
    return () => { if (wasDark) root.classList.add('dark'); delete root.dataset.paper }
  }, [])
}

export default function CreditReport() {
  const { id } = useParams()
  const navigate = useNavigate()
  useLightTheme()
  const q = useQuery({ queryKey: ['credit', Number(id)], queryFn: () => api<ApiResponse<Credit>>(`/credits/${id}`).then((r) => r.data) })
  const [show, setShow] = useState({ products: true, calendar: true, schedule: false, payments: false })
  const [printedAt] = useState(() => new Date())
  const [opts, setOpts] = useState(false) // en celular las casillas de secciones van plegadas
  const c = q.data

  useEffect(() => {
    if (!c) return
    const prev = document.title
    // Es el nombre que el navegador propone al «Guardar como PDF».
    document.title = `Crédito ${c.contract} - ${c.cus_name}`
    return () => { document.title = prev }
  }, [c])

  const data = useMemo(() => (c ? analyze(c, printedAt) : null), [c, printedAt])
  const refi = c?.status === 'REFINANCED'

  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 print:bg-white">
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(`/creditos?ver=${id}`))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowLeft size={16} /> Volver
          </button>
          <button type="button" onClick={() => setOpts((o) => !o)} aria-expanded={opts}
            className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100 sm:hidden">
            Secciones <ChevronDown size={15} className={opts ? 'rotate-180' : ''} />
          </button>
          <div className={`${opts ? 'flex' : 'hidden'} order-last w-full flex-wrap items-center gap-x-4 gap-y-2 pb-1 text-sm text-slate-600 sm:order-none sm:flex sm:w-auto sm:flex-1 sm:pb-0`}>
            {([['products', 'Productos'], ['calendar', 'Calendario'], ['schedule', 'Cronograma'], ['payments', 'Movimientos']] as const).map(([k, label]) => (
              <label key={k} className="inline-flex items-center gap-1.5">
                <input type="checkbox" className="accent-brand-600" checked={show[k]} onChange={(e) => setShow((s) => ({ ...s, [k]: e.target.checked }))} />
                {label}
              </label>
            ))}
          </div>
          <button type="button" onClick={() => window.print()} disabled={!c}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
            <Printer size={16} /> <span className="sm:hidden">Imprimir / PDF</span><span className="hidden sm:inline">Imprimir o guardar PDF</span>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[210mm] p-3 sm:p-6 print:max-w-none print:p-0">
        <ErrorBox error={q.error} />
        {!c || !data ? <p className="p-8 text-center text-sm text-slate-500">{q.isPending ? 'Cargando…' : ''}</p> : (
          <PrintFrame>
          <article className="report relative rounded-lg bg-white p-5 text-[12px] leading-snug shadow-card sm:p-8 print:rounded-none print:p-0 print:shadow-none">
            <Watermark page />
            {/* Encabezado */}
            <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-700 pb-3 sm:flex-nowrap print:flex-nowrap">
              <div className="flex items-center gap-3">
                <img src="/logo-cb.jpg" alt="Cooperativa de Servicios Múltiples CB" className="h-12 w-auto shrink-0" />
                <div>
                  <div className="text-[15px] font-bold text-slate-900">{COMPANY.name}</div>
                  <div className="mt-0.5 flex flex-wrap gap-x-3 text-[10.5px] text-slate-500">
                    <span className="inline-flex items-center gap-1"><Phone size={10} /> {COMPANY.phones.join(' · ')}</span>
                    <span className="inline-flex items-center gap-1"><Mail size={10} /> {COMPANY.email}</span>
                    <span className="inline-flex items-center gap-1"><MapPin size={10} /> {COMPANY.address}</span>
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[10.5px] font-semibold tracking-wider text-slate-500 uppercase">Reporte de crédito</div>
                <div className="text-lg font-bold tabular-nums">Contrato Nº {c.contract}</div>
                <div className="text-[10.5px] text-slate-500">Emitido el {longDate(printedAt)}</div>
              </div>
            </header>

            {/* Estado */}
            <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 ${data.tone.box}`}>
              <div className="font-semibold">{data.tone.title}</div>
              <div className="text-[11px]">{data.tone.detail}</div>
            </div>

            {/* Socio y crédito */}
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
              <Section title="Socio">
                <Dl rows={[
                  ['Nombre', <b key="n">{c.cus_name}</b>],
                  ['DNI', c.cus_idn],
                  ['Cód. modular', c.cus_codmod],
                  ['Cód. cargo', c.cus_appointment_code],
                  ['Condición laboral', c.cus_condition ? CONDITION[c.cus_condition] ?? c.cus_condition : null],
                  ['Centro de trabajo', c.workcenter],
                  ['Domicilio', c.cus_address],
                  ['Celular', c.cus_cellphone ?? c.cus_phone],
                  ['Teléfono', c.cus_phone && c.cus_phone !== c.cus_cellphone ? c.cus_phone : null],
                  ['Correo', c.cus_email],
                ]} />
              </Section>
              <Section title="Crédito">
                <Dl rows={[
                  ['Fecha de contrato', fmtDate(c.date)],
                  ['Convenio', <b key="a">{c.agreement ?? '—'}</b>],
                  ['Forma de pago', c.paymentmethod],
                  ['Frecuencia', FREQ[c.payment_frequency ?? ''] ?? c.payment_frequency],
                  ['Cuotas', <span key="q"><b>{c.num_installments}</b> × <b>{money(c.installment_amount)}</b></span>],
                  ['Primera / última cuota', data.first && data.last ? `${fmtDate(data.first)} — ${fmtDate(data.last)}` : null],
                  ['Tienda', c.store_name],
                  ['Vendedor', c.salesman],
                ]} />
              </Section>
            </div>

            {/* Resumen */}
            <div className="avoid-break mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-slate-300 bg-slate-300 sm:grid-cols-4 print:grid-cols-4">
              <Kpi label="Monto del crédito" value={money(c.amount)} hint={n(c.downpayment) ? `Inicial ${money(c.downpayment)}` : 'Sin cuota inicial'} />
              <Kpi label="Pagado" value={money(data.paidInstallments)} hint={`${data.paidCount} pago${data.paidCount === 1 ? '' : 's'}${data.discounts ? ` · desc. ${money(data.discounts)}` : ''}`} tone="text-emerald-700" />
              {refi
                ? <Kpi label="Saldo refinanciado" value={money(data.refinancedDebt)} hint={c.refinanced_into ? `Pasó al crédito #${c.refinanced_into}` : 'Pasó a otro crédito'} tone="text-sky-700" strong />
                : <Kpi label="Saldo por pagar" value={money(c.debt)} hint={`${data.pendingCount} cuota${data.pendingCount === 1 ? '' : 's'} pendiente${data.pendingCount === 1 ? '' : 's'}`} strong />}
              <Kpi label="Deuda vencida" value={money(data.overdueDebt)} hint={data.overdueCount ? `${data.overdueCount} cuota${data.overdueCount === 1 ? '' : 's'} · atraso ${data.late}` : 'Ninguna'} tone={data.overdueCount ? 'text-red-700' : 'text-slate-400'} />
              <div className="col-span-full bg-white px-3 py-2">
                <div className="mb-1 flex justify-between text-[10.5px] text-slate-500">
                  <span>Avance: {data.settled} de {data.total} cuotas</span>
                  <span>{data.pct}% pagado</span>
                </div>
                <div className="flex h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className="bg-emerald-600" style={{ width: `${data.pct}%` }} />
                  <div className="bg-red-500" style={{ width: `${data.overduePct}%` }} />
                </div>
              </div>
            </div>

            {show.products && c.lines.length > 0 && (
              <Section title="Productos" className="mt-5">
                <table className="w-full">
                  <thead><tr className="border-b border-slate-400 text-left text-[10px] tracking-wide text-slate-500 uppercase">
                    <th className="w-6 py-1">Nº</th><th className="py-1">Descripción</th><th className="w-14 py-1 text-right">Cant.</th>
                    <th className="w-24 py-1 text-right">P. unit.</th><th className="w-24 py-1 text-right">Importe</th>
                  </tr></thead>
                  <tbody>
                    {c.lines.map((l, i) => (
                      <tr key={i} className="avoid-break border-b border-slate-200 align-top">
                        <td className="py-1 text-slate-500">{i + 1}</td>
                        <td className="py-1">
                          {l.description}
                          {l.units.map((u, k) => (
                            <div key={k} className="text-[10.5px] text-slate-600">
                              {Object.entries(u).map(([lab, val]) => <span key={lab} className="mr-3"><b>{lab}:</b> {val}</span>)}
                            </div>
                          ))}
                          {l.refinanced_credit_id && <div className="text-[10.5px] text-slate-600">Saldo refinanciado del crédito #{l.refinanced_credit_id}</div>}
                        </td>
                        <td className="py-1 text-right tabular-nums">{l.quantity}</td>
                        <td className="py-1 text-right tabular-nums">{money(l.price, '')}</td>
                        <td className="py-1 text-right tabular-nums">{money(l.total, '')}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td colSpan={4} className="py-1 text-right font-semibold">Total</td><td className="py-1 text-right font-bold tabular-nums">{money(c.amount)}</td></tr></tfoot>
                </table>
              </Section>
            )}

            {show.calendar && data.years.length > 0 && (
              <Section title="Calendario de cuotas" className="avoid-break mt-5">
                {/* Celular: un bloque por año, en orden, con seis meses por fila. Pantalla grande e impresión: los 12 meses en una fila. */}
                <div className="space-y-3 sm:hidden print:hidden">
                  {data.years.map(([year, months]) => <CalYear key={year} year={year} months={months} refi={refi} />)}
                </div>
                <div className="hidden sm:block print:block">
                  <table className="w-full table-fixed border-separate border-spacing-x-0.5 border-spacing-y-1 text-[10.5px]">
                    <thead><tr className="text-slate-500">
                      <th className="w-10 text-left font-medium">Año</th>
                      {MONTHS.map((m) => <th key={m} className="font-medium">{m.slice(0, 3)}</th>)}
                    </tr></thead>
                    <tbody>
                      {data.years.map(([year, months]) => (
                        <tr key={year}>
                          <td className="font-semibold">{year}</td>
                          {months.map((list, m) => <td key={m} className="align-top"><CalMonth list={list} refi={refi} /></td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <CalendarLegend refinanced={c.installments.some((i) => calStateOf(i, refi) === 'refinanced')} />
              </Section>
            )}

            {show.schedule && (
              <Section title="Cronograma" className="mt-5">
                <SwipeHint />
                <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0 print:overflow-visible">
                <table className="w-full min-w-[31rem] sm:min-w-0 print:min-w-0">
                  <thead><tr className="border-b border-slate-400 text-left text-[10px] tracking-wide text-slate-500 uppercase">
                    <th className="w-8 py-1">Nº</th><th className="py-1">Vence</th><th className="py-1 text-right">Cuota</th>
                    <th className="py-1 text-right">Pagado</th><th className="py-1 text-right">Desc.</th><th className="py-1 text-right">Saldo</th>
                    <th className="py-1 pl-3">Estado</th>
                  </tr></thead>
                  <tbody>
                    {c.installments.map((i) => {
                      const s = stateOf(i, refi)
                      return (
                        <tr key={i.id} className={`avoid-break border-b border-slate-200 ${s === 'overdue' ? 'bg-red-50' : ''}`}>
                          <td className="py-0.5 tabular-nums">{i.num}</td>
                          <td className="py-0.5 tabular-nums">{fmtDate(i.date)}</td>
                          <td className="py-0.5 text-right tabular-nums">{money(i.amount, '')}</td>
                          <td className="py-0.5 text-right tabular-nums">{n(i.paid_amount) ? money(i.paid_amount, '') : '—'}</td>
                          <td className="py-0.5 text-right tabular-nums">{n(i.discounted_amount) ? money(i.discounted_amount, '') : '—'}</td>
                          <td className={`py-0.5 text-right tabular-nums ${s === 'overdue' ? 'font-semibold text-red-700' : ''}`}>{n(i.debt) && !refi ? money(i.debt, '') : '—'}</td>
                          <td className={`py-0.5 pl-3 ${STATE[s].text}`}>
                            {STATE[s].mark && <span className="mr-1">{STATE[s].mark}</span>}
                            {s === 'closed' ? 'Cerrada: saldo a cuota adicional' : STATE[s].label}
                            {i.additional && <span className="ml-1 rounded bg-slate-100 px-1 text-[10px] text-slate-600">adicional</span>}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot><tr className="font-semibold">
                    <td colSpan={2} className="py-1">Totales</td>
                    <td className="py-1 text-right tabular-nums">{money(data.scheduled, '')}</td>
                    <td className="py-1 text-right tabular-nums">{money(data.paidByInstallments, '')}</td>
                    <td className="py-1 text-right tabular-nums">{money(data.discounts, '')}</td>
                    <td className="py-1 text-right tabular-nums">{refi ? '—' : money(c.debt, '')}</td>
                    <td />
                  </tr></tfoot>
                </table>
                </div>
              </Section>
            )}

            {show.payments && (
              <Section title="Movimientos" className="mt-5">
                <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0 print:overflow-visible">
                <table className="w-full min-w-[26rem] sm:min-w-0 print:min-w-0">
                  <thead><tr className="border-b border-slate-400 text-left text-[10px] tracking-wide text-slate-500 uppercase">
                    <th className="py-1">Fecha</th><th className="py-1">Movimiento</th><th className="py-1">Forma</th>
                    <th className="py-1 text-right">Monto</th><th className="py-1 text-right">Saldo</th>
                  </tr></thead>
                  <tbody>
                    {data.moves.map((m, k) => (
                      <tr key={k} className="avoid-break border-b border-slate-200">
                        <td className="py-0.5 tabular-nums">{fmtDate(m.date)}</td>
                        <td className="py-0.5">{m.label}</td>
                        <td className="py-0.5 text-slate-600">{m.method ?? ''}</td>
                        <td className={`py-0.5 text-right tabular-nums ${m.amount < 0 ? 'text-emerald-700' : ''}`}>{m.amount < 0 ? '−' : ''}{money(Math.abs(m.amount), '')}</td>
                        <td className="py-0.5 text-right tabular-nums">{money(m.balance, '')}</td>
                      </tr>
                    ))}
                    {data.moves.length === 1 && <tr><td colSpan={5} className="py-2 text-center text-slate-500">Aún no hay pagos registrados.</td></tr>}
                  </tbody>
                  <tfoot><tr className="font-semibold">
                    <td colSpan={4} className="py-1 text-right">{refi ? `Saldo refinanciado${c.refinanced_into ? ` (crédito #${c.refinanced_into})` : ''}` : 'Saldo por pagar'}</td>
                    <td className="py-1 text-right font-bold tabular-nums">{money(refi ? data.refinancedDebt : c.debt)}</td>
                  </tr></tfoot>
                </table>
                </div>
                {data.discounts > 0 && <p className="mt-1 text-[10.5px] text-slate-500">Los descuentos ({money(data.discounts)}) se ven por cuota en el cronograma.</p>}
              </Section>
            )}

            <footer className="mt-6 flex flex-wrap justify-between gap-2 border-t border-slate-300 pt-2 text-[10px] text-slate-500">
              <span>Crédito #{c.id} · registrado por {c.add_by ?? '—'} el {fmtDate(c.add_time)}</span>
              <span>Montos en soles. «Pagado» no incluye la cuota inicial.</span>
            </footer>
          </article>
          </PrintFrame>
        )}
        <p className="no-print mt-3 text-center text-xs text-slate-500">
          Para guardarlo como PDF, en la ventana de impresión elige «Guardar como PDF». <Link to={`/creditos?ver=${id}`} className="underline">Ver el crédito</Link>
        </p>
      </div>
    </div>
  )
}

function analyze(c: Credit, now: Date) {
  const inst = c.installments
  const today = isoDate(now)
  const states = inst.map((i) => stateOf(i, c.status === 'REFINANCED'))
  const overdue = inst.filter((_, k) => states[k] === 'overdue')
  const overdueDebt = overdue.reduce((s, i) => s + n(i.debt), 0)
  const oldest = overdue.map((i) => i.date).sort()[0]
  const late = oldest ? lateness(daysBetween(oldest, now)) : '—'
  const scheduled = inst.reduce((s, i) => s + n(i.amount), 0)
  const paidByInstallments = inst.reduce((s, i) => s + n(i.paid_amount), 0)
  const discounts = inst.reduce((s, i) => s + n(i.discounted_amount), 0)
  const installmentPays = c.payments.filter((p) => p.installment_num !== null)
  const paidInstallments = installmentPays.reduce((s, p) => s + n(p.amount), 0)
  const settled = states.filter((s) => s === 'paid' || s === 'closed').length
  const refinancedDebt = inst.filter((_, k) => states[k] === 'refinanced').reduce((s, i) => s + n(i.debt), 0)
  const pendingCount = states.filter((s) => s === 'overdue' || s === 'partial' || s === 'pending').length
  const base = Math.max(scheduled, 0.01)
  const pct = Math.min(100, Math.round(((paidByInstallments + discounts) / base) * 100))
  const overduePct = Math.min(100 - pct, Math.round((overdueDebt / base) * 100))

  // Calendario: año → 12 meses → cuotas de ese mes
  const byYear = new Map<number, Installment[][]>()
  for (const i of inst) {
    const [y, m] = i.date.slice(0, 7).split('-').map(Number)
    if (!byYear.has(y)) byYear.set(y, Array.from({ length: 12 }, () => []))
    byYear.get(y)![m - 1].push(i)
  }
  const years = [...byYear.entries()].sort((a, b) => a[0] - b[0])

  // Movimientos con saldo después de cada uno (se parte del monto financiado)
  let balance = n(c.amount)
  const moves: { date: string; label: string; method: string | null; amount: number; balance: number }[] = [
    { date: c.date, label: 'Crédito otorgado', method: null, amount: balance, balance },
  ]
  for (const p of c.payments) {
    balance -= n(p.amount)
    moves.push({ date: p.date, label: p.installment_num === null ? 'Pago de cuota inicial' : `Pago cuota ${p.installment_num}`,
      method: p.method, amount: -n(p.amount), balance: Math.max(balance, 0) })
  }

  let tone: { box: string; title: string; detail: string }
  if (c.status === 'PAID') tone = { box: 'border-emerald-300 bg-emerald-50 text-emerald-900', title: 'Crédito cancelado', detail: 'No tiene saldo pendiente.' }
  else if (c.status === 'REFINANCED') tone = { box: 'border-sky-300 bg-sky-50 text-sky-900', title: 'Crédito refinanciado', detail: c.refinanced_into ? `Su saldo pasó al crédito #${c.refinanced_into}.` : 'Su saldo pasó a otro crédito.' }
  else if (overdue.length) tone = { box: 'border-red-300 bg-red-50 text-red-900', title: `Con ${overdue.length} cuota${overdue.length === 1 ? '' : 's'} vencida${overdue.length === 1 ? '' : 's'}: ${money(overdueDebt)}`, detail: `Vencida desde el ${fmtDate(oldest!)} · atraso de ${late}` }
  else {
    const next = inst.find((i) => n(i.debt) > 0 && i.date >= today)
    tone = { box: 'border-emerald-300 bg-emerald-50 text-emerald-900', title: 'Al día', detail: next ? `Próxima cuota: ${money(next.debt)} el ${fmtDate(next.date)}` : '' }
  }

  return {
    overdueDebt, overdueCount: overdue.length, late, refinancedDebt, scheduled, paidByInstallments, discounts, paidInstallments,
    paidCount: installmentPays.length, settled, total: inst.length, pendingCount, pct, overduePct, years, moves, tone,
    first: inst[0]?.date, last: inst[inst.length - 1]?.date,
  }
}

function Section({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <h2 className="mb-1.5 border-b border-dotted border-brand-700/60 pb-0.5 text-[11px] font-bold tracking-wider text-brand-700 uppercase">{title}</h2>
      {children}
    </section>
  )
}

function Dl({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
        <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="min-w-0">{v}</dd></div>
      ))}
    </dl>
  )
}

function Kpi({ label, value, hint, tone = '', strong }: { label: string; value: string; hint?: string; tone?: string; strong?: boolean }) {
  return (
    <div className="bg-white px-3 py-2">
      <div className="text-[10px] tracking-wide text-slate-500 uppercase">{label}</div>
      <div className={`tabular-nums ${strong ? 'text-[17px] font-bold' : 'text-[15px] font-semibold'} ${tone}`}>{value}</div>
      {hint && <div className="text-[10px] text-slate-500">{hint}</div>}
    </div>
  )
}

function CalendarLegend({ refinanced }: { refinanced: boolean }) {
  const keys: CalState[] = ['unpaid', 'paid', 'partial', 'pending', ...(refinanced ? ['refinanced' as const] : [])]
  return (
    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[10px] text-slate-600 sm:mt-1.5 sm:flex sm:flex-wrap sm:gap-y-1 print:mt-1.5 print:flex print:flex-wrap print:gap-y-1">
      {keys.map((s) => (
        <span key={s} className="inline-flex items-center gap-1">
          <span className={`inline-block h-3.5 w-8 shrink-0 rounded border text-center text-[8.5px] leading-3 tabular-nums ${CAL[s].cell}`}>
            <span className={CAL[s].amount}>0.00</span>
          </span>
          {s === 'partial' ? 'Pagado en parte (lo cobrado)' : CAL[s].label}
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-3.5 w-8 shrink-0 rounded border border-slate-300 text-center text-[8.5px] leading-3 font-semibold text-red-600">-0.00</span>
        Descuento
      </span>
      <span className="inline-flex items-center gap-1">
        <span className={`inline-block h-3.5 w-8 shrink-0 rounded border text-center text-[8.5px] leading-3 italic tabular-nums ${CAL.pending.cell}`}>0.00</span>
        Cuota adicional (cursiva)
      </span>
    </div>
  )
}

/** Un año del calendario en pantallas angostas; el semestre sin cuotas no se muestra. */
function CalYear({ year, months, refi }: { year: number; months: Installment[][]; refi: boolean }) {
  const count = months.reduce((s, l) => s + l.length, 0)
  return (
    <div>
      <div className="mb-1 flex items-center gap-2">
        <span className="text-[13px] font-bold text-slate-800">{year}</span>
        <span className="h-px flex-1 bg-slate-200" />
        <span className="text-[10px] text-slate-500">{count} cuota{count === 1 ? '' : 's'}</span>
      </div>
      <div className="space-y-1.5">
        {[0, 6].filter((from) => months.slice(from, from + 6).some((l) => l.length)).map((from) => (
          <div key={from} className="grid grid-cols-6 gap-1">
            {months.slice(from, from + 6).map((list, m) => (
              <div key={m} className="min-w-0">
                <div className={`mb-0.5 text-center text-[10px] ${list.length ? 'font-medium text-slate-600' : 'text-slate-400'}`}>{MONTHS[from + m].slice(0, 3)}</div>
                <CalMonth list={list} refi={refi} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Las cuotas de un mes; sin cuotas queda un hueco tenue, para que la fila no se vea cortada. */
function CalMonth({ list, refi }: { list: Installment[]; refi: boolean }) {
  if (!list.length) return <div className="h-7 rounded bg-slate-50" />
  return list.map((i) => <CalCell key={i.id} i={i} refi={refi} />)
}

/** Casilla de una cuota en el «Calendario de cuotas». */
function CalCell({ i, refi }: { i: Installment; refi: boolean }) {
  const state = calStateOf(i, refi)
  const st = CAL[state]
  const disc = n(i.discounted_amount)
  // Pagada en parte: se ve lo cobrado de verdad (el monto de la cuota queda en el título al pasar el mouse).
  const partial = state === 'partial'
  return (
    <div title={`Cuota ${i.num}${i.additional ? ' (adicional)' : ''} · ${st.label}${partial ? ` · cobrado ${money(i.paid_amount)} de ${money(i.amount)}` : ''}${disc > 0 ? ` · descuento ${money(disc)}` : ''}`}
      className={`mb-0.5 rounded border px-0.5 py-[3px] text-center tabular-nums ${st.cell} ${i.additional ? 'italic' : ''}`}>
      <div className="text-[8.5px] leading-none opacity-70">#{i.num}{i.additional ? ' ad.' : ''}</div>
      <div className={`text-[9.5px] leading-tight tracking-tight sm:tracking-normal print:tracking-normal ${st.amount} ${partial ? 'font-semibold' : ''}`}>{money(partial ? i.paid_amount : i.amount, '')}</div>
      {disc > 0 && <div className="text-[9px] leading-tight font-semibold text-red-600">-{money(disc, '')}</div>}
    </div>
  )
}

/** Solo en celular: avisa que la tabla se desliza hacia los lados. */
function SwipeHint() {
  return <p className="mb-1 text-[10.5px] text-slate-400 sm:hidden print:hidden">Desliza la tabla hacia los lados para ver todas las columnas →</p>
}
