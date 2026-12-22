import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Download, FileText, ReceiptText, Settings2 } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CountUp from '../components/CountUp'
import { Button, ErrorBox, Input, PageHeader, Select, SkeletonRows } from '../components/ui'
import { api } from '../lib/api'
import { downloadFile } from '../lib/download'
import { fmtDate, money } from '../lib/format'
import { toast } from '../lib/toast'

export interface Worker { id: number; name: string; active: boolean; credits: number; document?: string | null }
export interface Item {
  no: number; transaction_date: string; credit_id: number; contract: string; customer_document: string | null; customer_name: string
  agreement: string | null; transaction_amount: string; non_commissionable: string; commissionable: string; rate: string; commission: string
}
export interface Statement {
  worker: Worker; start: string; end: string; items: Item[]
  total_amount: string; total_non_commissionable: string; total_commissionable: string; total_commission: string
}
interface SummaryRow { worker_id: number; name: string; credits: number; amount: string; commissionable: string; commission: string }

const iso = (d: Date) => d.toISOString().slice(0, 10)
const monthStart = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), 1)) }
const pct = (r: string) => `${(Number(r) * 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-surface px-4 py-3 shadow-card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold tabular-nums ${strong ? 'text-brand-700 dark:text-brand-300' : ''}`}><CountUp text={value} /></div>
    </div>
  )
}

/** Comisiones e Incentivos › Reporte de ventas y comisiones por vendedor (como GNSIS NEXT), con resumen de todos. */
export default function Commissions() {
  const [params, setParams] = useSearchParams()
  const start = params.get('startDate') ?? monthStart()
  const end = params.get('endDate') ?? iso(new Date())
  const worker = Number(params.get('participantId')) || 0
  const set = (k: string, v: string) => setParams((p) => { if (v) p.set(k, v); else p.delete(k); return p }, { replace: true })
  const valid = start && end && start <= end

  const workers = useQuery({ queryKey: ['icm-workers'], queryFn: () => api<Worker[]>('/icm/workers') })
  const summary = useQuery({
    queryKey: ['icm-summary', start, end], enabled: !!valid && !worker,
    queryFn: () => api<SummaryRow[]>('/icm/summary', { query: { startDate: start, endDate: end } }),
  })
  const st = useQuery({
    queryKey: ['icm-statement', worker, start, end], enabled: !!valid && !!worker,
    queryFn: () => api<Statement>(`/icm/workers/${worker}/statement`, { query: { startDate: start, endDate: end } }),
  })
  const totals = useMemo(() => (summary.data ?? []).reduce((a, r) => ({ credits: a.credits + r.credits, amount: a.amount + Number(r.amount), com: a.com + Number(r.commission) }), { credits: 0, amount: 0, com: 0 }), [summary.data])

  const download = async () => {
    try { toast.success('Reporte descargado', await downloadFile(`/icm/workers/${worker}/statement.xlsx`, { startDate: start, endDate: end })) }
    catch (e) { toast.error('No se pudo descargar', (e as Error).message) }
  }

  return (
    <>
      <PageHeader title="Reporte de ventas y comisiones" subtitle="Comisión sobre lo comisionable: monto del crédito menos la deuda refinanciada que trae."
        actions={<Link to="/comisiones/porcentajes"><Button variant="secondary"><Settings2 size={15} /> Porcentajes</Button></Link>} />

      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_auto_auto_auto]">
        <Select value={worker || ''} onChange={(e) => set('participantId', e.target.value)} aria-label="Vendedor">
          <option value="">Todos los vendedores (resumen)</option>
          {workers.data?.map((w) => <option key={w.id} value={w.id}>{w.name}{w.active ? '' : ' (inactivo)'}</option>)}
        </Select>
        <Input type="date" value={start} onChange={(e) => set('startDate', e.target.value)} aria-label="Desde" title="Desde" />
        <Input type="date" value={end} onChange={(e) => set('endDate', e.target.value)} aria-label="Hasta" title="Hasta" />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!worker || !st.data?.items.length} onClick={download} title="Excel"><Download size={15} /> Excel</Button>
          <Button disabled={!worker || !st.data?.items.length} title="Constancia para entregar al colaborador"
            onClick={() => window.open(`/comisiones/${worker}/constancia?startDate=${start}&endDate=${end}`, '_blank')}><FileText size={15} /> Constancia PDF</Button>
        </div>
      </div>
      {!valid && <p className="mb-3 text-sm text-rose-600">«Hasta» debe ser igual o posterior a «Desde».</p>}
      <ErrorBox error={workers.error ?? summary.error ?? st.error} />

      {!worker ? (
        <>
          <div className="mb-4 stat-grid grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="Créditos del periodo" value={String(totals.credits)} />
            <Stat label="Monto vendido" value={money(totals.amount)} />
            <Stat label="Comisiones" value={money(totals.com)} strong />
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
            <table className="rtable w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr><th className="px-3 py-2">Vendedor</th><th className="px-3 py-2 text-right">Créditos</th><th className="px-3 py-2 text-right">Monto</th>
                  <th className="px-3 py-2 text-right">Comisionable</th><th className="px-3 py-2 text-right">Comisión</th></tr>
              </thead>
              <tbody className={summary.isFetching ? 'opacity-60' : ''}>
                {summary.isPending && valid && <SkeletonRows cols={5} />}
                {summary.data?.map((r) => (
                  <tr key={r.worker_id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => set('participantId', String(r.worker_id))}>
                    <td className="px-3 py-2 font-medium">{r.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{r.credits}</td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(r.amount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(r.commissionable)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap">{money(r.commission)}</td>
                  </tr>
                ))}
                {summary.data?.length === 0 && <tr><td colSpan={5} className="px-3 py-10 text-center text-slate-500">No hay créditos en el periodo.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <button type="button" onClick={() => set('participantId', '')} className="mb-3 inline-flex items-center gap-1 text-sm text-brand-700 hover:underline"><ArrowLeft size={15} /> Todos los vendedores</button>
          {st.data && (
            <div className="mb-4 stat-grid grid grid-cols-1 gap-3 sm:grid-cols-4">
              <Stat label="Créditos" value={String(st.data.items.length)} />
              <Stat label="Monto" value={money(st.data.total_amount)} />
              <Stat label="Comisionable" value={money(st.data.total_commissionable)} />
              <Stat label="Comisión" value={money(st.data.total_commission)} strong />
            </div>
          )}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
            <table className="rtable w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <tr><th className="px-3 py-2">Nº</th><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Crédito</th><th className="px-3 py-2">DNI</th>
                  <th className="px-3 py-2">Cliente</th><th className="px-3 py-2">Convenio</th><th className="px-3 py-2 text-right">Monto</th>
                  <th className="px-3 py-2 text-right">Refinanciado</th><th className="px-3 py-2 text-right">Comisionable</th>
                  <th className="px-3 py-2 text-center">%</th><th className="px-3 py-2 text-right">Comisión</th></tr>
              </thead>
              <tbody className={st.isFetching ? 'opacity-60' : ''}>
                {st.isPending && <SkeletonRows cols={11} />}
                {st.data?.items.map((i) => (
                  <tr key={i.credit_id} className="border-t border-slate-100">
                    <td className="px-3 py-1.5 text-xs text-slate-500">{i.no}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">{fmtDate(i.transaction_date)}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap"><Link to={`/creditos?ver=${i.credit_id}`} className="text-brand-700 hover:underline">{i.contract}</Link></td>
                    <td className="px-3 py-1.5 font-mono text-xs">{i.customer_document}</td>
                    <td className="px-3 py-1.5">{i.customer_name}</td>
                    <td className="px-3 py-1.5 text-slate-600">{i.agreement ?? '—'}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{money(i.transaction_amount)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap text-slate-500">{Number(i.non_commissionable) ? money(i.non_commissionable) : '—'}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{money(i.commissionable)}</td>
                    <td className="px-3 py-1.5 text-center tabular-nums">{pct(i.rate)}</td>
                    <td className="px-3 py-1.5 text-right font-semibold tabular-nums whitespace-nowrap">{money(i.commission)}</td>
                  </tr>
                ))}
                {st.data?.items.length === 0 && (
                  <tr><td colSpan={11} className="px-3 py-10 text-center text-slate-500"><ReceiptText size={24} className="mx-auto mb-1 text-slate-400" />{st.data.worker.name} no tiene créditos en el periodo.</td></tr>
                )}
              </tbody>
              {!!st.data?.items.length && (
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                  <tr><td colSpan={6} className="px-3 py-2 text-right">Totales</td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(st.data.total_amount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(st.data.total_non_commissionable)}</td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(st.data.total_commissionable)}</td>
                    <td />
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(st.data.total_commission)}</td></tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}
    </>
  )
}
