import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { countActive, EmptyRow, ErrorBox, Input, MoreFilters, PageHeader, Pager, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate, money } from '../lib/format'
import type { ApiList } from '../lib/types'
import { PLoanView, StatusPill, type PLoanPayment } from './PLoans'

const PAGE_SIZE = 25

export default function PLoanPayments() {
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState<number | null>(null)
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1) }
  const list = useQuery({
    queryKey: ['ploans', 'payments', { q, dateFrom, dateTo, page }],
    queryFn: () => api<ApiList<PLoanPayment>>('/ploans/payments', { query: { q, date_from: dateFrom, date_to: dateTo, page, take: PAGE_SIZE } }),
    placeholderData: keepPreviousData,
  })
  return (
    <>
      <PageHeader title="Pagos de préstamos" />
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative lg:col-span-2">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="DNI, nombre, código de préstamo o recibo…" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
        </div>
        <MoreFilters active={countActive(dateFrom, dateTo)}>
          <div className="flex gap-1">
            <Input type="date" value={dateFrom} onChange={(e) => reset(setDateFrom)(e.target.value)} aria-label="Desde" />
            <Input type="date" value={dateTo} onChange={(e) => reset(setDateTo)(e.target.value)} aria-label="Hasta" />
          </div>
        </MoreFilters>
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">DNI</th><th className="px-3 py-2">Cliente</th><th className="px-3 py-2">Convenio</th>
              <th className="px-3 py-2">Préstamo</th><th className="px-3 py-2">Modo</th><th className="px-3 py-2">Cuotas</th><th className="px-3 py-2 text-right">Monto</th>
              <th className="px-3 py-2">Estado</th><th className="px-3 py-2">Responsable</th></tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((p) => (
              <tr key={p.id} className={`border-t border-slate-100 ${p.loan_id ? 'cursor-pointer hover:bg-slate-50' : ''}`} onClick={() => p.loan_id && setViewing(p.loan_id)}>
                <td className="px-3 py-2 whitespace-nowrap">{p.record_date ? fmtDate(p.record_date) : '—'}</td>
                <td className="px-3 py-2 font-mono text-xs">{p.doc_number ?? '—'}</td>
                <td className="px-3 py-2">{p.customer_name ?? '—'}</td>
                <td className="px-3 py-2 text-xs">{p.agreement ?? '—'}</td>
                <td className="px-3 py-2 font-mono text-xs">{p.loan_code ?? '—'}</td>
                <td className="px-3 py-2 text-xs">{p.paymentmethod ?? '—'}</td>
                <td className="px-3 py-2">{p.installments ?? '—'}</td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">{money(p.amount)}</td>
                <td className="px-3 py-2"><StatusPill value={p.status} /></td>
                <td className="px-3 py-2 text-slate-600">{p.responsible_name ?? '—'}</td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={10}>No hay pagos con esos filtros.</EmptyRow>}
            {list.isPending && <SkeletonRows cols={10} />}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['pago', 'pagos']} />
      </div>
      {viewing !== null && <PLoanView id={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
