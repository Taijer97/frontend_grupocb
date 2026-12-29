import { FileMinus2, FileSpreadsheet, Settings } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Grid from '../components/Grid'
import { NotePicker, StatusBadge, TestBadge, VoidBadge, VoidedBadge } from '../components/EDocNote'
import { DocModal } from '../components/EDocs'
import { ImportedBadge, UnifyImportDialog } from '../components/EDocsUnify'
import { Button, PageHeader } from '../components/ui'
import { KIND_LABEL, STATUS, type DocRef, type EDocListRow } from '../lib/edocs'
import type { FilterValues } from '../lib/columnFilters'
import { fmtDate, money } from '../lib/format'
import { useGrid, type GridCol, type QuickFilter } from '../lib/useGrid'
import { UI, useCan } from '../lib/permissions'

/** Emisión electrónica › Comprobantes: los emitidos aquí, con su estado en SUNAT, y los importados de Unify. */
const COLUMNS: GridCol<EDocListRow>[] = [
  {
    key: 'label', label: 'Comprobante', title: true, filter: { kind: 'list', param: 'kind', options: [{ value: '03', label: 'Boletas' }, { value: '01', label: 'Facturas' }, { value: '07', label: 'Notas de crédito' }, { value: '08', label: 'Notas de débito' }] },
    cell: (d) => <span className="font-medium whitespace-nowrap text-brand-700">{KIND_LABEL[d.kind]} {d.label}</span>,
  },
  { key: 'date', label: 'Fecha', filter: { kind: 'dates', from: 'date_from', to: 'date_to' }, cell: (d) => <span className="whitespace-nowrap tabular-nums">{fmtDate(d.issued_at)}{d.source === 'SISTEMA' && ` ${d.issued_at.slice(11, 16)}`}</span> },
  { key: 'client', label: 'Cliente', filter: { kind: 'text', param: 'client', placeholder: 'Nombre o documento…' }, cell: (d) => <>{d.client_name}{d.client_doc !== '-' && <div className="text-xs text-slate-500">{d.client_doc}</div>}</> },
  { key: 'issuer', label: 'Empresa', sort: false, cell: (d) => <span className="text-xs">{d.issuer_name}</span> },
  { key: 'store', label: 'Tienda', sort: false, cell: (d) => <span className="text-xs">{d.store_name}</span> },
  { key: 'total', label: 'Total', align: 'right', filter: { kind: 'range', min: 'total_min', max: 'total_max' }, cell: (d) => <span className="whitespace-nowrap">{money(d.total)}</span> },
  {
    key: 'sunat', label: 'SUNAT', sort: false,
    cell: (d) => <span className="inline-flex flex-wrap gap-1">{d.source === 'UNIFY' ? <ImportedBadge /> : d.void_status !== 'ACEPTADO' && <StatusBadge status={d.status} />}<VoidBadge status={d.void_status} />{d.voided_by && <VoidedBadge by={d.voided_by} />}{d.environment === 'BETA' && <TestBadge />}</span>,
  },
]
const QUICK: QuickFilter[] = [
  { key: 'source', label: 'Origen', filter: { kind: 'list', param: 'source', options: [{ value: 'SISTEMA', label: 'Emitidos aquí' }, { value: 'UNIFY', label: 'Importados' }], all: 'Todos los orígenes' } },
  { key: 'state', label: 'Estado', filter: { kind: 'list', param: 'state', options: Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })), all: 'Todos los estados' } },
  { key: 'environment', label: 'Ambiente', filter: { kind: 'list', param: 'environment', options: [{ value: 'PRODUCCION', label: 'Reales' }, { value: 'BETA', label: 'De prueba' }], all: 'Reales y de prueba' } },
]
/** Los importados no tienen estado en SUNAT ni son de prueba: al elegir uno se quita lo que lo contradice. */
const adjust = (p: FilterValues): FilterValues => (p.source === 'UNIFY' ? { ...p, state: '', environment: '' } : p.state || p.environment === 'BETA' ? { source: 'SISTEMA', ...p } : p)

export default function EDocs() {
  const can = useCan()
  const [params, setParams] = useSearchParams()
  const saleId = params.get('venta')
  const [viewing, setViewing] = useState<(DocRef & { note?: boolean }) | null>(null)
  const [picking, setPicking] = useState(false)
  const [importing, setImporting] = useState(false)
  const g = useGrid<EDocListRow>({
    id: 'edocs', queryKey: ['edocs', 'list'], path: '/edocs', columns: COLUMNS, quick: QUICK, period: 'date', sort: '-date', extra: { sale_id: saleId }, adjust,
  })
  return (
    <>
      <PageHeader title="Comprobantes electrónicos" subtitle="Boletas, facturas y notas enviadas a SUNAT. Los pendientes se reintentan solos cada 10 minutos."
        actions={<>{can([UI.comprobantes], 'add') && <Button onClick={() => setPicking(true)}><FileMinus2 size={15} /> Emitir nota</Button>}
          {can([UI.comprobantes], 'add') && <Button variant="secondary" onClick={() => setImporting(true)}><FileSpreadsheet size={15} /> Importar de Unify</Button>}
          {can([UI.emisionConfig]) && <Link to="/emision/configuracion"><Button variant="secondary"><Settings size={15} /> Configuración</Button></Link>}</>} />
      {saleId && <p className="mb-3 text-sm text-slate-600">Solo los de la venta #{saleId}. <button type="button" className="text-brand-700 underline" onClick={() => setParams({})}>Ver todos</button></p>}
      <Grid g={g} label="Comprobantes electrónicos" noun={['comprobante', 'comprobantes']} placeholder="Cliente, DNI, número o serie" rowKey={(d) => `${d.source}-${d.id}`}
        onOpen={setViewing} openHint="Ver el comprobante" empty="Todavía no hay comprobantes electrónicos." />
      {picking && <NotePicker onClose={() => setPicking(false)} onPick={(d) => { setPicking(false); setViewing({ source: d.source, id: d.id, note: true }) }} />}
      {viewing && <DocModal doc={viewing} note={viewing.note} onClose={() => setViewing(null)} />}
      {importing && <UnifyImportDialog onClose={() => setImporting(false)} />}
    </>
  )
}
