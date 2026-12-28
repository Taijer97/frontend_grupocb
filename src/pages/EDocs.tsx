import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search, Settings } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EDocModal, StatusBadge, TestBadge } from '../components/EDocs'
import { Button, EmptyRow, ErrorBox, Input, PageHeader, Pager, Select, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { KIND_LABEL, STATUS, type EDocRow } from '../lib/edocs'
import { fmtDate, money } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import type { ApiList } from '../lib/types'

/** Emisión electrónica › Comprobantes: boletas y facturas enviadas a SUNAT, con su estado. */
const TAKE = 25

export default function EDocs() {
  const can = useCan()
  const [params, setParams] = useSearchParams()
  const saleId = params.get('venta')
  const [q, setQ] = useState('')
  const [f, setF] = useState({ state: '', kind: '', environment: '', date_from: '', date_to: '' })
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState<number | null>(null)
  const search = useDebounced(q)
  const query = { q: search, ...f, sale_id: saleId, page, take: TAKE }
  const list = useQuery({ queryKey: ['edocs', 'list', query], queryFn: () => api<ApiList<EDocRow>>('/edocs', { query }), placeholderData: keepPreviousData })
  const set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setPage(1) }
  const rows = list.data?.data ?? []
  return (
    <>
      <PageHeader title="Comprobantes electrónicos" subtitle="Boletas y facturas enviadas a SUNAT. Los pendientes se reintentan solos cada 10 minutos."
        actions={can([UI.emisionConfig]) && <Link to="/emision/configuracion"><Button variant="secondary"><Settings size={15} /> Configuración</Button></Link>} />
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-[1fr_auto_auto_auto_auto_auto]">
        <div className="relative col-span-2 lg:col-span-1"><Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Cliente, DNI, RUC o número (B001-123)" aria-label="Buscar" /></div>
        <Select value={f.state} onChange={(e) => set({ state: e.target.value })} aria-label="Estado">
          <option value="">Todos los estados</option>{Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </Select>
        <Select value={f.kind} onChange={(e) => set({ kind: e.target.value })} aria-label="Tipo"><option value="">Boletas y facturas</option><option value="03">Boletas</option><option value="01">Facturas</option></Select>
        <Select value={f.environment} onChange={(e) => set({ environment: e.target.value })} aria-label="Ambiente"><option value="">Reales y de prueba</option><option value="PRODUCCION">Reales</option><option value="BETA">De prueba</option></Select>
        <Input type="date" value={f.date_from} onChange={(e) => set({ date_from: e.target.value })} aria-label="Desde" title="Desde" />
        <Input type="date" value={f.date_to} onChange={(e) => set({ date_to: e.target.value })} aria-label="Hasta" title="Hasta" />
      </div>
      {saleId && <p className="mb-3 text-sm text-slate-600">Solo los de la venta #{saleId}. <button type="button" className="text-brand-700 underline" onClick={() => setParams({})}>Ver todos</button></p>}
      <ErrorBox error={list.error} />
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="rtable w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              <tr><th className="px-3 py-2">Comprobante</th><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Cliente</th><th className="px-3 py-2">Empresa</th><th className="px-3 py-2">Tienda</th><th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2">SUNAT</th></tr>
            </thead>
            <tbody className={list.isFetching ? 'opacity-60' : ''}>
              {rows.map((d) => (
                <tr key={d.id} onClick={() => setViewing(d.id)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                  <td className="rt-title px-3 py-2 whitespace-nowrap"><button type="button" className="font-medium text-brand-700 hover:underline">{KIND_LABEL[d.kind]} {d.label}</button></td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDate(d.issued_at)} {d.issued_at.slice(11, 16)}</td>
                  <td className="px-3 py-2">{d.client_name}{d.client_doc !== '-' && <div className="text-xs text-slate-500">{d.client_doc}</div>}</td>
                  <td className="px-3 py-2 text-xs">{d.issuer_name}</td>
                  <td className="px-3 py-2 text-xs">{d.store_name}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{money(d.total)}</td>
                  <td className="px-3 py-2"><span className="inline-flex flex-wrap gap-1"><StatusBadge status={d.status} />{d.environment === 'BETA' && <TestBadge />}</span></td>
                </tr>
              ))}
              {list.data && rows.length === 0 && <EmptyRow cols={7}>No hay comprobantes electrónicos con esos filtros.</EmptyRow>}
              {list.isPending && <SkeletonRows cols={7} />}
            </tbody>
          </table>
        </div>
      </div>
      <Pager page={page} total={list.data?.total ?? 0} pageSize={TAKE} onPage={setPage} noun={['comprobante', 'comprobantes']} />
      {viewing && <EDocModal id={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
