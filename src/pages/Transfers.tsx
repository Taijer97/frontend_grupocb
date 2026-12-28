import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowRight, Eye, Plus, Search, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, EmptyRow, ErrorBox, Input, Modal, PageHeader, Pager, Select, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { useLocations } from '../lib/catalog'
import { fmtDate } from '../lib/format'
import type { ApiList, ApiResponse, Transfer, TransferSummary } from '../lib/types'
import { UI, useCan } from '../lib/permissions'

const PAGE_SIZE = 25

export default function Transfers() {
  const can = useCan()
  const locations = useLocations()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState<number | null>(null)
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1) }

  const list = useQuery({
    queryKey: ['transfers', { q, fromId, toId, dateFrom, dateTo, page }],
    queryFn: () => api<ApiList<TransferSummary>>('/transfers', {
      query: { q, from_location_id: fromId, to_location_id: toId, date_from: dateFrom, date_to: dateTo, page, take: PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })

  return (
    <>
      <PageHeader title="Movimientos de stock" actions={can([UI.movimientos], 'add') && <Link to="/compras/movimientos/nuevo"><Button><Plus size={16} /> Nuevo movimiento</Button></Link>} />
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_1fr_1fr_auto_auto_auto]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="Producto, código o nota…" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
        </div>
        <Select value={fromId} onChange={(e) => reset(setFromId)(e.target.value)} aria-label="Origen">
          <option value="">Origen: todos</option>
          {locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
        <Select value={toId} onChange={(e) => reset(setToId)(e.target.value)} aria-label="Destino">
          <option value="">Destino: todos</option>
          {locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
        <Input type="date" value={dateFrom} onChange={(e) => reset(setDateFrom)(e.target.value)} aria-label="Desde" title="Desde" />
        <Input type="date" value={dateTo} onChange={(e) => reset(setDateTo)(e.target.value)} aria-label="Hasta" title="Hasta" />
        {(search || fromId || toId || dateFrom || dateTo) ? (
          <Button variant="secondary" onClick={() => { setSearch(''); setFromId(''); setToId(''); setDateFrom(''); setDateTo(''); setPage(1) }}>
            <X size={15} /> Limpiar
          </Button>
        ) : <span className="hidden lg:block" />}
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Origen</th><th className="w-6" /><th className="px-3 py-2">Destino</th>
              <th className="px-3 py-2 text-right">Productos</th>
              <th className="px-3 py-2">Nota</th><th className="px-3 py-2">Registrado por</th><th className="w-10" /></tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((t) => (
              <tr key={t.id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => setViewing(t.id)}>
                <td className="px-3 py-2 text-xs text-slate-500">{t.id}</td>
                <td className="px-3 py-2 whitespace-nowrap">{t.date ? fmtDate(t.date) : '—'}</td>
                <td className="px-3 py-2 text-slate-700">{t.from_location_name}</td>
                <td className="w-6 text-slate-400 max-sm:hidden!"><ArrowRight size={13} /></td>
                <td className="px-3 py-2 font-medium">{t.to_location_name}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums" title={`${t.items ?? 0} producto(s), ${t.units ?? 0} unidad(es)`}>
                  {t.units ?? 0} <span className="text-xs text-slate-500">und.</span>{(t.items ?? 0) > 1 && <span className="ml-1 text-xs text-slate-400">· {t.items} prod.</span>}
                </td>
                <td className="max-w-md truncate px-3 py-2 text-slate-600" title={t.note ?? ''}>{t.note || '—'}</td>
                <td className="px-3 py-2 text-slate-600">{t.add_by ?? '—'}</td>
                <td className="px-3 py-2 text-slate-400"><Eye size={15} /></td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={9}>No hay movimientos con esos filtros.</EmptyRow>}
            {list.isPending && <SkeletonRows cols={9} />}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['movimiento', 'movimientos']} />
      </div>
      {viewing !== null && <TransferDetail id={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}

function TransferDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useQuery({ queryKey: ['transfer', id], queryFn: () => api<ApiResponse<Transfer>>(`/transfers/${id}`).then((r) => r.data) })
  const d = t.data
  return (
    <Modal wide open title={`Movimiento #${id}`} onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Cerrar</Button>}>
      <ErrorBox error={t.error} />
      {!d ? <p className="text-sm text-slate-500">Cargando…</p> : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-base">
            <span>{d.from_location_name}</span><ArrowRight size={16} className="text-slate-400" /><b>{d.to_location_name}</b>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div><dt className="text-xs text-slate-500">Fecha</dt><dd className="font-medium">{d.date ? fmtDate(d.date) : '—'}</dd></div>
            <div><dt className="text-xs text-slate-500">Registrado por</dt><dd className="font-medium">{d.add_by ?? '—'} · {fmtDate(d.add_time)}</dd></div>
            {d.note && <div className="col-span-full"><dt className="text-xs text-slate-500">Nota</dt><dd>{d.note}</dd></div>}
          </dl>
          <table className="w-full rounded-md border border-slate-200">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr><th className="px-2 py-1.5">Producto</th><th className="px-2 py-1.5 text-right">Cant.</th></tr>
            </thead>
            <tbody>
              {d.lines.map((l) => (
                <tr key={l.id} className="border-t border-slate-100 align-top">
                  <td className="px-2 py-1.5">
                    <span className="font-mono text-xs text-slate-500">{l.product_code}</span> {l.product_name}
                    {l.units.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {l.units.map((u, i) => <span key={i} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.6875rem]">{Object.values(u).join(' / ')}</span>)}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{l.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  )
}
