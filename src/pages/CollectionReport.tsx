import CountUp from '../components/CountUp'
import { useQuery } from '@tanstack/react-query'
import { Download, FileSpreadsheet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import CollectionFilters, { defaultFilters, filterQuery, type CollectionFilterValues } from '../components/CollectionFilters'
import { Button, EmptyRow, ErrorBox, PageHeader, SkeletonRows } from '../components/ui'
import { api } from '../lib/api'
import { downloadFile } from '../lib/download'
import { MONTHS, fmtDate, money } from '../lib/format'
import { toast } from '../lib/toast'
import type { PendingList } from '../lib/types'

const PREVIEW = 100

export default function CollectionReport() {
  const [filters, setFilters] = useState<CollectionFilterValues>(defaultFilters)
  const [busy, setBusy] = useState(false)
  const list = useQuery({
    queryKey: ['collections', 'pending', filters, '', false],
    queryFn: () => api<PendingList>('/collections/pending', { query: filterQuery(filters) }),
  })
  const rows = list.data?.data ?? []
  const prevDebt = rows.reduce((s, r) => s + Number(r.previous_debt), 0)
  const period = `${MONTHS[filters.month - 1]} ${filters.year}`

  const download = async () => {
    setBusy(true)
    try {
      toast.success('Reporte descargado', await downloadFile('/collections/report.xlsx', filterQuery(filters)))
    } catch (e) {
      toast.error('No se pudo descargar', e instanceof Error ? e.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Reporte de créditos por cobrar" subtitle="Cuotas con saldo del mes, por socio, con la deuda vencida de meses anteriores."
        actions={<Button data-tour="reporte-excel" onClick={download} disabled={busy || !rows.length}><Download size={16} /> {busy ? 'Generando…' : 'Descargar Excel'}</Button>} />
      <CollectionFilters value={filters} onChange={setFilters} />
      <ErrorBox error={list.error} />

      <div data-tour="reporte-totales" className="mb-4 stat-grid grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Socios" value={list.data?.summary.customers.toLocaleString('es-PE')} />
        <Stat label="Cuotas del mes" value={list.data?.summary.count.toLocaleString('es-PE')} />
        <Stat label={`Por cobrar · ${period}`} value={list.data && money(list.data.summary.pending)} strong />
        <Stat label="Deuda vencida anterior" value={list.data && money(prevDebt)} warn={prevDebt > 0} />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><FileSpreadsheet size={16} className="text-brand-600" /> Vista previa</h2>
          {rows.length > PREVIEW && <span className="text-xs text-slate-500">Primeras {PREVIEW} de {rows.length.toLocaleString('es-PE')} filas; el Excel trae todas.</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="rtable w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2">Socio</th><th className="px-3 py-2">Convenio</th><th className="px-3 py-2">Contrato</th>
                <th className="px-3 py-2">Cuota</th><th className="px-3 py-2">Vence</th><th className="px-3 py-2 text-right">Por cobrar</th>
                <th className="px-3 py-2 text-right">Deuda anterior</th><th className="px-3 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className={list.isFetching ? 'opacity-60' : ''}>
              {rows.slice(0, PREVIEW).map((r) => (
                <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="min-w-56 px-3 py-2">
                    <div>{r.customer}</div>
                    <div className="text-xs text-slate-500">DNI {r.dni ?? '—'}{r.codmod ? ` · Cód. ${r.codmod}` : ''}</div>
                  </td>
                  <td className="px-3 py-2 text-xs">{r.agreement ?? '—'}</td>
                  <td className="px-3 py-2"><Link to={`/creditos?ver=${r.credit_id}`} className="font-mono text-xs text-brand-700 hover:underline">{r.contract}</Link></td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap">{r.num}{r.num_installments ? `/${r.num_installments}` : ''}{r.additional ? ' (adic.)' : ''}</td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{money(r.pending)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${Number(r.previous_debt) > 0 ? 'text-amber-700' : 'text-slate-400'}`}>{money(r.previous_debt)}</td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums whitespace-nowrap">{money(Number(r.pending) + Number(r.previous_debt))}</td>
                </tr>
              ))}
              {list.data && rows.length === 0 && <EmptyRow cols={8}>No hay créditos por cobrar en {period} con esos filtros.</EmptyRow>}
              {list.isPending && <SkeletonRows cols={8} />}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

function Stat({ label, value, strong, warn }: { label: string; value: string | undefined; strong?: boolean; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-surface px-4 py-3 shadow-card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold sm:text-xl tabular-nums ${strong ? 'text-brand-700' : warn ? 'text-amber-700' : 'text-slate-900'}`}>
        {value !== undefined ? <CountUp text={value} /> : <span className="inline-block h-6 w-20 animate-pulse rounded bg-slate-200 align-middle" />}
      </div>
    </div>
  )
}
