import { ArrowLeft, Download, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { COMPANY } from '../lib/company'
import { downloadFile } from '../lib/download'
import { money } from '../lib/format'
import { NOWRAP, loadProcessReport, reportToXlsxBody, type Cell, type ReportSection, type Tone } from '../lib/processReport'
import { toast } from '../lib/toast'
import { useLightTheme } from './CreditReport'
import PrintFrame from '../components/PrintFrame'
import Watermark from '../components/Watermark'

const TONE: Record<Tone, { box: string; dot: string }> = {
  ok: { box: 'border-brand-200 bg-brand-50 text-brand-800', dot: 'bg-brand-600' },
  warn: { box: 'border-amber-200 bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  bad: { box: 'border-red-200 bg-red-50 text-red-800', dot: 'bg-red-600' },
  info: { box: 'border-violet-200 bg-violet-50 text-violet-800', dot: 'bg-violet-600' },
  muted: { box: 'border-slate-200 bg-slate-50 text-slate-700', dot: 'bg-slate-400' },
}

const KPI_COLS: Record<number, string> = {
  2: 'lg:grid-cols-2 print:grid-cols-2', 3: 'lg:grid-cols-3 print:grid-cols-3',
  4: 'lg:grid-cols-4 print:grid-cols-4', 5: 'lg:grid-cols-5 print:grid-cols-5',
}

const fmt = (v: Cell, isMoney?: boolean) => (v === null || v === '' ? '' : isMoney && typeof v === 'number' ? money(v) : String(v))

/** Reporte final de «Procesar pagos» (el último procesado en este navegador): imprimir, PDF o Excel. */
export default function ProcessPaymentsReport({ mode = 'credit' }: { mode?: 'credit' | 'loan' }) {
  const base = mode === 'loan' ? { api: '/ploans/collect', path: '/prestamos/procesar' } : { api: '/collections', path: '/cobranzas/procesar-pagos' }
  useLightTheme()
  const navigate = useNavigate()
  const [r] = useState(() => loadProcessReport(mode))
  const [detail, setDetail] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!r) return
    const prev = document.title
    document.title = `Reporte de pagos - ${r.subtitle}`
    return () => { document.title = prev }
  }, [r])

  const excel = async () => {
    if (!r) return
    setBusy(true)
    try { toast.success('Excel descargado', await downloadFile(`${base.api}/process-report.xlsx`, {}, reportToXlsxBody(r))) }
    catch (e) { toast.error('No se pudo descargar', e instanceof Error ? e.message : undefined) }
    finally { setBusy(false) }
  }

  const sections = r?.sections.filter((s) => detail || s.key !== 'all') ?? []
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 print:bg-white">
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[297mm] flex-wrap items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => navigate(base.path)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowLeft size={16} /> Volver<span className="hidden sm:inline">&nbsp;a Procesar pagos</span>
          </button>
          <label className="ml-auto inline-flex items-center gap-1.5 text-sm text-slate-600">
            <input type="checkbox" className="accent-brand-600" checked={detail} onChange={(e) => setDetail(e.target.checked)} />
            <span className="sm:hidden">Detalle de cuotas</span><span className="hidden sm:inline">Incluir detalle de todas las cuotas</span>
          </label>
          <button type="button" onClick={excel} disabled={!r || busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <Download size={16} /> <span className="max-[400px]:sr-only">{busy ? 'Generando…' : 'Excel'}</span>
          </button>
          <button type="button" onClick={() => window.print()} disabled={!r}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
            <Printer size={16} /> <span className="sm:hidden">PDF</span><span className="hidden sm:inline">Imprimir o guardar PDF</span>
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[297mm] p-3 sm:p-6 print:max-w-none print:p-0">
        {!r ? (
          <p className="rounded-lg bg-white p-8 text-center text-sm text-slate-500 shadow-card">
            Todavía no hay un reporte: aparece aquí después de procesar pagos en este navegador.
          </p>
        ) : (
          <PrintFrame>
          <article className="report relative rounded-lg bg-white p-5 text-[12px] leading-snug shadow-card sm:p-8 print:rounded-none print:p-0 print:shadow-none">
            <Watermark page />
            <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-700 pb-3">
              <div className="flex items-center gap-3">
                <img src="/logo-cb.jpg" alt="Cooperativa de Servicios Múltiples CB" className="h-11 w-auto shrink-0" />
                <div>
                  <div className="text-[15px] font-bold">{COMPANY.name}</div>
                  <div className="text-[11px] text-slate-500">{r.subtitle}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10.5px] font-semibold tracking-wider text-slate-500 uppercase">{r.title}</div>
                <div className="text-[11px] text-slate-500">
                  Procesado por {r.by} · {new Date(r.created_at).toLocaleString('es-PE', { dateStyle: 'long', timeStyle: 'short' })}
                </div>
              </div>
            </header>

            <div className={`mt-4 grid grid-cols-2 gap-2 sm:gap-3 ${KPI_COLS[r.kpis.length] ?? KPI_COLS[3]}`}>
              {r.kpis.map((k) => (
                <div key={k.label} className={`avoid-break rounded-lg border px-3 py-2 ${TONE[k.tone].box}`}>
                  <div className="text-[10.5px] font-semibold tracking-wide uppercase opacity-80">{k.label}</div>
                  <div className="text-base font-bold tabular-nums sm:text-lg">{money(k.value)}</div>
                  <div className="text-[10.5px] opacity-80">{k.hint}</div>
                </div>
              ))}
            </div>

            <section className="avoid-break mt-5">
              <h2 className="mb-1.5 text-[13px] font-bold text-slate-800">Resumen</h2>
              <dl className="grid gap-x-8 sm:grid-cols-2 print:grid-cols-2">
                {r.summary.map((x) => (
                  <div key={x.label} className="flex justify-between gap-3 border-b border-slate-100 py-1">
                    <dt className="text-slate-600">{x.label}</dt>
                    <dd className="font-medium whitespace-nowrap tabular-nums">{x.money ? money(x.value) : String(x.value)}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {sections.map((s) => <Section key={s.key} s={s} />)}
          </article>
          </PrintFrame>
        )}
      </div>
    </div>
  )
}

function Section({ s }: { s: ReportSection }) {
  return (
    <section className="mt-6">
      <h2 className="flex items-center gap-2 text-[13px] font-bold text-slate-800">
        <span className={`size-2 rounded-full ${TONE[s.tone].dot}`} /> {s.title}
        <span className="rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">{s.rows.length}</span>
      </h2>
      <p className="mb-1.5 text-[11px] text-slate-500">{s.hint}<span className="sm:hidden print:hidden"> Desliza la tabla hacia los lados →</span></p>
      {s.rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-200 px-3 py-2 text-slate-500">Ninguno.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-200 print:overflow-visible">
          <table className="w-full min-w-[44rem] sm:min-w-0 print:min-w-0">
            <thead className="bg-slate-50 text-left text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
              <tr>{s.columns.map((c) => <th key={c.label} className={`px-2 py-1.5 ${c.money ? 'text-right' : ''} ${NOWRAP.has(c.label) ? 'whitespace-nowrap' : ''}`}>{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {s.rows.map((row, i) => (
                <tr key={i} className="border-t border-slate-100 align-top">
                  {row.map((v, j) => (
                    <td key={j} className={`px-2 py-1 ${s.columns[j]?.money ? 'text-right whitespace-nowrap tabular-nums' : NOWRAP.has(s.columns[j]?.label) ? 'whitespace-nowrap' : ''}`}>{fmt(v, s.columns[j]?.money)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
            {s.total && (
              <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                <tr>{s.total.map((v, j) => (
                  <td key={j} className={`px-2 py-1 ${s.columns[j]?.money ? 'text-right whitespace-nowrap tabular-nums' : ''}`}>{fmt(v, s.columns[j]?.money)}</td>
                ))}</tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </section>
  )
}
