import { useQuery } from '@tanstack/react-query'
import { ArrowRight, FileSpreadsheet, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MoreMenu } from '../components/DataGrid'
import Grid, { Cut } from '../components/Grid'
import { Button, ErrorBox, Modal, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { useLocations } from '../lib/catalog'
import { downloadFile } from '../lib/download'
import { fmtDate } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { toast } from '../lib/toast'
import type { ApiResponse, Transfer, TransferSummary } from '../lib/types'
import { useGrid, type GridCol } from '../lib/useGrid'

function Products({ t }: { t: TransferSummary }) {
  const [first, ...rest] = t.products ?? []
  const more = (t.items ?? 0) - 1
  if (!first) return <>—</>
  return (
    <span className="flex items-center gap-1.5" title={[first, ...rest, ...(more > rest.length ? [`y ${more - rest.length} más`] : [])].join('\n')}>
      <span className="font-medium text-slate-800 sm:max-w-56 sm:truncate">{first}</span>
      {more > 0 && <span className="shrink-0 rounded-full bg-slate-100 px-1.5 text-[0.6875rem] font-medium whitespace-nowrap text-slate-600">+{more}</span>}
      <span className="text-xs font-normal text-slate-400 sm:hidden">#{t.id}</span>
    </span>
  )
}

const columns = (places: { value: string; label: string }[]): GridCol<TransferSummary>[] => [
  { key: 'id', label: 'ID', align: 'right', phone: 'hide', width: 'w-16', filter: { kind: 'text', param: 'id', placeholder: 'ID exacto', numeric: true }, cell: (t) => <span className="text-slate-500">{t.id}</span> },
  { key: 'date', label: 'Fecha', width: 'w-24', filter: { kind: 'dates', from: 'date_from', to: 'date_to' }, cell: (t) => <span className="tabular-nums">{t.date ? fmtDate(t.date) : '—'}</span> },
  { key: 'from_location_name', label: 'Origen', filter: { kind: 'list', param: 'from_location_id', options: places }, cell: (t) => t.from_location_name },
  {
    key: 'to_location_name', label: 'Destino', filter: { kind: 'list', param: 'to_location_id', options: places },
    cell: (t) => <span className="inline-flex items-center gap-1.5"><ArrowRight size={13} className="shrink-0 text-slate-400 max-sm:hidden" />{t.to_location_name}</span>,
  },
  { key: 'products', label: 'Productos', title: true, sort: false, filter: { kind: 'text', param: 'product', placeholder: 'Nombre o código…' }, cell: (t) => <Products t={t} /> },
  { key: 'items', label: 'N° productos', align: 'right', hidden: true, filter: { kind: 'range', min: 'items_min', max: 'items_max', integer: true }, cell: (t) => t.items ?? 0 },
  { key: 'units', label: 'Unidades', align: 'right', filter: { kind: 'range', min: 'units_min', max: 'units_max', integer: true }, cell: (t) => <span className="font-medium">{(t.units ?? 0).toLocaleString('es-PE')}</span> },
  { key: 'note', label: 'Nota', filter: { kind: 'text', param: 'note' }, cell: (t) => <Cut text={t.note} max="sm:max-w-40" /> },
  { key: 'add_by', label: 'Registrado por', hidden: true, filter: { kind: 'text', param: 'add_by', placeholder: 'Nombre…' }, cell: (t) => <Cut text={t.add_by} max="sm:max-w-36" /> },
  { key: 'add_time', label: 'Registro', hidden: true, filter: { kind: 'dates', from: 'add_from', to: 'add_to' }, cell: (t) => <span className="tabular-nums">{fmtDate(t.add_time)} {t.add_time.slice(11, 16)}</span> },
]

export default function Transfers() {
  const can = useCan()
  const locations = useLocations()
  const places = (locations.data ?? []).map((l) => ({ value: String(l.id), label: l.name }))
  const [params, setParams] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const viewing = params.get('ver') ? Number(params.get('ver')) : null
  const g = useGrid<TransferSummary>({
    id: 'transfers', queryKey: ['transfers'], path: '/transfers', columns: columns(places), sort: '-date', period: 'date',
    quick: [{ key: 'place', label: 'Origen o destino', hint: 'Movimientos que salen o llegan a este lugar', filter: { kind: 'list', param: 'location_id', options: places, all: 'Todos los lugares' } }],
  })
  const exportExcel = async () => {
    setExporting(true)
    try {
      toast.success('Excel descargado', await downloadFile('/transfers/export.xlsx', g.query))
    } catch (e) {
      toast.error('No se pudo exportar', e instanceof Error ? e.message : undefined)
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeader title="Movimientos de stock" actions={can([UI.movimientos], 'add') && <Link to="/compras/movimientos/nuevo"><Button><Plus size={16} /> Nuevo movimiento</Button></Link>} />
      <Grid g={g} label="Movimientos de stock" noun={['movimiento', 'movimientos']} placeholder="Producto, código, serie, nota o ID"
        onOpen={(t) => setParams({ ver: String(t.id) })} openHint="Ver el movimiento" empty="Todavía no hay movimientos."
        more={<MoreMenu items={[{ label: exporting ? 'Exportando…' : 'Exportar a Excel', icon: <FileSpreadsheet size={15} />, onClick: exportExcel, disabled: exporting || !g.total }]} />} />
      {viewing !== null && <TransferDetail id={viewing} onClose={() => setParams({})} />}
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
