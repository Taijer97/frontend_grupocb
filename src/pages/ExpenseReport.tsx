import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Mail, MapPin, Phone, Printer } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import PrintFrame from '../components/PrintFrame'
import { ErrorBox } from '../components/ui'
import Watermark from '../components/Watermark'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useStores } from '../lib/catalog'
import { COMPANY } from '../lib/company'
import { monthBounds, monthName, monthRange, PAY_METHODS, useExpenseCategories, voucherText, type ExpenseReport as Report } from '../lib/expenses'
import { fmtDate, fmtDateTime, money, MONTHS } from '../lib/format'
import type { ApiResponse } from '../lib/types'
import { useLightTheme } from './CreditReport'

/*
 * Reporte de gastos de oficina: total del periodo por categoría y por sede, y el detalle de cada sede,
 * listo para imprimir o guardar en PDF (A4, con marca de agua y sin el encabezado del navegador).
 * No incluye los gastos anulados (se indica cuántos hubo).
 */

const longDate = (d: Date) => d.toLocaleString('es-PE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const pct = (part: string | number, total: string | number) => (Number(total) ? `${((Number(part) / Number(total)) * 100).toFixed(1)}%` : '—')

export default function ExpenseReport() {
  useLightTheme()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [sp, setSp] = useSearchParams()
  const stores = useStores()
  const cats = useExpenseCategories()
  // Siempre un mes completo: el elegido, el de la rendición que lo abrió («desde») o el actual
  const thisYear = Number(monthRange().from.slice(0, 4))
  const [defYear, defMonth] = (sp.get('desde') || monthRange().from).split('-').map(Number)
  const year = Number(sp.get('anio')) || defYear
  const month = Number(sp.get('mes')) || defMonth
  const { from, to } = monthBounds(year, month)
  const store = sp.get('tienda') ?? ''
  const cat = sp.get('categoria') ?? ''
  const mode = sp.get('forma') ?? '' // solo lo reembolsable o solo lo de caja chica
  const fixed = sp.get('rendicion') === '1' // abierto desde una rendición: el mes y la sede ya están dados
  const [printedAt] = useState(() => new Date())
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    if (v) n.set(k, v)
    else n.delete(k)
    setSp(n, { replace: true })
  }

  const params = { date_from: from, date_to: to, store_id: store, category_id: cat, mode }
  const q = useQuery({
    queryKey: ['expense-report', params],
    queryFn: () => api<ApiResponse<Report>>('/expenses/report', { query: params }).then((r) => r.data),
  })
  const r = q.data
  const catName = cats.data?.find((c) => String(c.id) === cat)?.name

  useEffect(() => {
    const prev = document.title
    document.title = `gastos-oficina-${from.slice(0, 7)}` // nombre sugerido al guardar como PDF
    return () => { document.title = prev }
  }, [from])

  const field = 'h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm'
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 print:bg-white">
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/gastos'))}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowLeft size={16} /> Volver
          </button>
          <button type="button" onClick={() => window.print()} disabled={!r}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50 sm:order-last">
            <Printer size={16} /> <span className="sm:hidden">Imprimir / PDF</span><span className="hidden sm:inline">Imprimir o guardar PDF</span>
          </button>
          {fixed ? (
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold">Rendición de {r?.period ? monthName(r.period.year, r.period.month) : '…'}</div>
              <div className="truncate text-xs text-slate-500">{r?.store_name ?? ''}</div>
            </div>
          ) : (
          <div className="grid w-full grid-cols-2 gap-2 text-sm sm:flex sm:w-auto sm:flex-1 sm:flex-wrap">
            <label className="flex flex-col text-[11px] text-slate-500">Mes
              <select className={field} value={month} onChange={(e) => set('mes', e.target.value)}>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
            <label className="flex flex-col text-[11px] text-slate-500">Año
              <select className={field} value={year} onChange={(e) => set('anio', e.target.value)}>
                {Array.from({ length: 5 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            {(stores.data?.length ?? 0) > 1 && (
              <label className="flex flex-col text-[11px] text-slate-500">Sede
                <select className={field} value={store} onChange={(e) => set('tienda', e.target.value)}>
                  <option value="">Todas las sedes</option>
                  {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            )}
            <label className="flex flex-col text-[11px] text-slate-500">Categoría
              <select className={field} value={cat} onChange={(e) => set('categoria', e.target.value)}>
                <option value="">Todas</option>
                {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col text-[11px] text-slate-500">Forma
              <select className={field} value={mode} onChange={(e) => set('forma', e.target.value)}>
                <option value="">Todas</option><option value="REEMBOLSO">Por reembolso</option><option value="CAJA">Caja chica</option>
              </select>
            </label>
          </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-[210mm] p-3 sm:p-6 print:max-w-none print:p-0">
        <ErrorBox error={q.error} />
        {!r ? <p className="p-8 text-center text-sm text-slate-500">{q.isFetching ? 'Cargando…' : ''}</p> : (
          <PrintFrame>
            <article className="report relative rounded-lg bg-white p-5 text-[12px] leading-snug shadow-card sm:p-8 print:rounded-none print:p-0 print:shadow-none">
              <Watermark page />
              <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-700 pb-3 sm:flex-nowrap print:flex-nowrap">
                <div className="flex items-center gap-3">
                  <img src="/logo-cb.jpg" alt={COMPANY.name} className="h-12 w-auto shrink-0" />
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
                  <div className="text-[10.5px] font-semibold tracking-wider text-slate-500 uppercase">Reporte de gastos de oficina</div>
                  <div className="text-lg font-bold tabular-nums">{MONTHS[Number(r.date_from.slice(5, 7)) - 1]} {r.date_from.slice(0, 4)}</div>
                  <div className="text-[10.5px] text-slate-500">{r.store_name ?? 'Todas las sedes'}{catName ? ` · ${catName}` : ''}{!fixed && mode ? (mode === 'CAJA' ? ' · Caja chica' : ' · Por reembolso') : ''}</div>
                </div>
              </header>

              {r.period && r.period.status !== 'ABIERTA' && (
                <div className="mt-3 rounded-md border border-slate-200 px-3 py-2 text-[11px]">
                  <b>Rendición de {monthName(r.period.year, r.period.month)}</b>
                  {' · '}enviada a revisión por {r.period.sent_by} el {fmtDateTime(r.period.sent_time)} ({money(r.period.sent_amount)})
                  {r.period.status === 'ENVIADA' && <> · <b>pendiente de reembolso</b></>}
                  {r.period.status === 'OBSERVADA' && <> · <b>observada</b> por {r.period.observed_by}: «{r.period.observation}»</>}
                  {r.period.status === 'CERRADA' && <> · <b>reembolsada</b> {money(r.period.reimbursed_amount)} el {fmtDate(r.period.reimbursed_date ?? '')}
                    {' '}({PAY_METHODS.find(([v]) => v === r.period!.reimbursed_method)?.[1] ?? r.period.reimbursed_method}{r.period.reimbursed_ref ? ` · ${r.period.reimbursed_ref}` : ''}) por {r.period.closed_by}; mes cerrado</>}
                </div>
              )}

              <div className="mt-4 grid grid-cols-3 divide-x divide-slate-200 rounded-md border border-slate-200">
                <Kpi label="Total gastado" value={money(r.amount)} strong />
                <Kpi label="Gastos" value={r.count.toLocaleString('es-PE')} hint={r.voided_count ? `${r.voided_count} anulado${r.voided_count === 1 ? '' : 's'}, no suman` : undefined} />
                <Kpi label={r.stores.length === 1 ? 'Sede' : 'Sedes'} value={r.stores.length === 1 ? r.stores[0].store_name.replace(/^TIENDA CB - /, '') : String(r.stores.length)} />
              </div>

              {r.count === 0 ? (
                <p className="mt-6 rounded-md border border-dashed border-slate-300 p-6 text-center text-slate-500">No hay gastos registrados en este periodo.</p>
              ) : (
                <>
                  <div className={`mt-5 grid gap-5 ${r.stores.length > 1 ? 'sm:grid-cols-2 print:grid-cols-2' : ''}`}>
                    <Section title="Por categoría">
                      <Summary rows={r.by_category.map((c) => [c.name, c.count, c.amount])} total={r.amount} />
                    </Section>
                    {r.stores.length > 1 && (
                      <Section title="Por sede">
                        <Summary rows={r.stores.map((s) => [s.store_name, s.count, s.amount])} total={r.amount} />
                      </Section>
                    )}
                  </div>

                  {r.stores.map((s) => (
                    <Section key={s.store_id} title={`Detalle · ${s.store_name}`} className="mt-6">
                      {/* en celular el comprobante y el proveedor van debajo de la descripción; la hoja impresa no cambia */}
                      <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:overflow-visible sm:px-0 print:mx-0 print:overflow-visible print:px-0">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="border-b border-slate-300 text-left text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                            <th className="py-1 pr-2">Fecha</th><th className="py-1 pr-2">Categoría</th><th className="py-1 pr-2">Descripción</th>
                            <th className="py-1 pr-2 not-print:max-sm:hidden">Comprobante</th><th className="py-1 pr-2 not-print:max-sm:hidden">Pagado a</th><th className="py-1 text-right">Monto</th>
                          </tr>
                        </thead>
                        <tbody>
                          {s.items.map((e) => (
                            <tr key={e.id} className="avoid-break border-b border-slate-100 align-top">
                              <td className="py-1 pr-2 whitespace-nowrap tabular-nums">{fmtDate(e.date)}</td>
                              <td className="py-1 pr-2">{e.category}</td>
                              <td className="py-1 pr-2">{e.description}{e.note ? <span className="block text-[10.5px] text-slate-500">{e.note}</span> : null}
                                <span className="block text-[10.5px] text-slate-500 sm:hidden print:hidden">{[voucherText(e), e.payee].filter(Boolean).join(' · ')}</span></td>
                              <td className="py-1 pr-2 whitespace-nowrap not-print:max-sm:hidden">{voucherText(e)}</td>
                              <td className="py-1 pr-2 not-print:max-sm:hidden">{e.payee ?? '—'}{e.payee_doc ? <span className="block text-[10.5px] text-slate-500">{e.payee_doc}</span> : null}</td>
                              <td className="py-1 text-right whitespace-nowrap tabular-nums">{money(e.amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="font-semibold">
                            <td colSpan={2} className="not-print:max-sm:hidden" />
                            <td colSpan={3} className="pt-1.5 pr-2 text-right">Total {s.store_name} ({s.count} {s.count === 1 ? 'gasto' : 'gastos'})</td>
                            <td className="pt-1.5 text-right whitespace-nowrap tabular-nums">{money(s.amount)}</td>
                          </tr>
                        </tfoot>
                      </table>
                      </div>
                    </Section>
                  ))}
                </>
              )}

              <div className="avoid-break mt-20 grid grid-cols-2 gap-16 text-center text-[11px]">
                <div className="border-t border-slate-700 pt-1">Elaborado por<div className="text-slate-500">{user?.fullname ?? ''}</div></div>
                <div className="relative border-t border-slate-700 pt-1">V.º B.º Gerencia{r.period?.closed_by && <div className="text-slate-500">{r.period.closed_by}</div>}
                  {r.period?.status === 'CERRADA' && (
                    <div aria-hidden className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 rotate-[-10deg] rounded-md border-[3px] border-emerald-600/70 px-3 py-1 text-center text-emerald-700/80">
                      <div className="text-lg font-black tracking-widest">REEMBOLSADO</div>
                      <div className="text-[10px] font-semibold whitespace-nowrap">{fmtDate(r.period.reimbursed_date ?? '')} · {money(r.period.reimbursed_amount)}</div>
                    </div>
                  )}
                </div>
              </div>

              <footer className="mt-6 flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-2 text-[10.5px] text-slate-500">
                <span>Emitido el {longDate(printedAt)}</span>
                <span>Montos en soles. No incluye gastos anulados.</span>
              </footer>
            </article>
          </PrintFrame>
        )}
      </div>
    </div>
  )
}

function Section({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <h2 className="mb-1.5 border-b border-dotted border-brand-700/60 pb-0.5 text-[11px] font-bold tracking-wider text-brand-700 uppercase">{title}</h2>
      {children}
    </section>
  )
}

function Kpi({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className="min-w-0 px-3 py-2 not-print:max-sm:px-2">
      <div className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">{label}</div>
      <div className={`tabular-nums break-words ${strong ? 'text-lg font-bold text-brand-700 not-print:max-sm:text-[15px]' : 'text-base font-semibold not-print:max-sm:text-[13px]'}`}>{value}</div>
      {hint && <div className="text-[10.5px] text-slate-500">{hint}</div>}
    </div>
  )
}

function Summary({ rows, total }: { rows: [string, number, string][]; total: string }) {
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b border-slate-300 text-left text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
          <th className="py-1 pr-2" /><th className="py-1 pr-2 text-right">Gastos</th><th className="py-1 pr-2 text-right">%</th><th className="py-1 text-right">Monto</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, count, amount]) => (
          <tr key={name} className="border-b border-slate-100">
            <td className="py-1 pr-2">{name}</td>
            <td className="py-1 pr-2 text-right tabular-nums">{count}</td>
            <td className="py-1 pr-2 text-right text-slate-500 tabular-nums">{pct(amount, total)}</td>
            <td className="py-1 text-right whitespace-nowrap tabular-nums">{money(amount)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="font-semibold">
          <td className="pt-1.5 pr-2">Total</td>
          <td className="pt-1.5 pr-2 text-right tabular-nums">{rows.reduce((s, r) => s + r[1], 0)}</td>
          <td className="pt-1.5 pr-2 text-right tabular-nums">100%</td>
          <td className="pt-1.5 text-right whitespace-nowrap tabular-nums">{money(total)}</td>
        </tr>
      </tfoot>
    </table>
  )
}
