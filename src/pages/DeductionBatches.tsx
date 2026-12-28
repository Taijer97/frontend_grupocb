import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileSpreadsheet, FileText, Lock, LockOpen, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import RegisterProgress from '../components/RegisterProgress'
import { Button, ConfirmDialog, countActive, EmptyRow, ErrorBox, Field, Input, Modal, MoreFilters, PageHeader, Pager, Select, SkeletonRows } from '../components/ui'
import { api } from '../lib/api'
import { useAgreements, usePaymentMethods } from '../lib/catalog'
import { downloadFile } from '../lib/download'
import { MONTHS, money } from '../lib/format'
import { useStamped } from '../lib/registerProgress'
import { toast } from '../lib/toast'
import type { ApiList, ApiResponse, DeductionBatch, DeductionLine } from '../lib/types'
import { UI, useCan } from '../lib/permissions'

const SLOW = 'Sigue en proceso; con muchos socios puede tardar.'
const PAGE_SIZE = 25
const NOW = new Date()
const period = (b: { year: number; month: number }) => `${MONTHS[b.month - 1]} ${b.year}`

async function download(b: DeductionBatch, kind: 'txt' | 'xlsx') {
  try {
    toast.success('Archivo descargado', await downloadFile(`/deduction-batches/${b.id}/file.${kind}`))
  } catch (e) {
    toast.error('No se pudo descargar', e instanceof Error ? e.message : undefined)
  }
}

export default function DeductionBatches() {
  const can = useCan()
  const qc = useQueryClient()
  const agreements = useAgreements()
  const [params, setParams] = useSearchParams()
  const [year, setYear] = useState('')
  const [agreementId, setAgreementId] = useState('')
  const [state, setState] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const viewing = params.get('ver') ? Number(params.get('ver')) : null

  const list = useQuery({
    queryKey: ['deduction-batches', { year, agreementId, state, page }],
    queryFn: () => api<ApiList<DeductionBatch>>('/deduction-batches', {
      query: { year, agreement_id: agreementId, closed: state === '' ? undefined : state === 'closed', page, take: PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1) }

  return (
    <>
      <PageHeader title="Generar Planillas" subtitle="Planilla de descuento mensual por convenio: cuotas de créditos y de préstamos personales que se piden descontar a la entidad."
        actions={can([UI.periodos], 'add') && <Button data-tour="planilla-nueva" onClick={() => setCreating(true)}><Plus size={16} /> Generar planilla</Button>} />

      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3 lg:w-2/3">
        <MoreFilters active={countActive(year, agreementId, state)}>
          <Select value={year} onChange={(e) => reset(setYear)(e.target.value)} aria-label="Año">
            <option value="">Todos los años</option>
            {Array.from({ length: 10 }, (_, i) => NOW.getFullYear() + 1 - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
          <Select value={agreementId} onChange={(e) => reset(setAgreementId)(e.target.value)} aria-label="Convenio">
            <option value="">Todos los convenios</option>
            {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname} — {a.name}</option>)}
          </Select>
          <Select value={state} onChange={(e) => reset(setState)(e.target.value)} aria-label="Estado">
            <option value="">Abiertos y cerrados</option>
            <option value="open">Abiertos</option>
            <option value="closed">Cerrados</option>
          </Select>
        </MoreFilters>
      </div>

      <ErrorBox error={list.error} />
      <div data-tour="planilla-lista" className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Periodo</th><th className="px-3 py-2">Convenio</th><th className="px-3 py-2">Forma de pago</th>
              <th className="px-3 py-2 text-right">Créditos</th><th className="px-3 py-2 text-right">Préstamos</th><th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Estado</th><th className="px-3 py-2 text-right">Archivos</th>
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((b) => (
              <tr key={b.id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => setParams({ ver: String(b.id) })}>
                <td className="px-3 py-2 font-medium whitespace-nowrap">{period(b)}</td>
                <td className="px-3 py-2"><div>{b.agreement}</div><div className="text-xs text-slate-500">{b.agreement_name}</div></td>
                <td className="px-3 py-2 text-xs">{b.paymentmethod}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap"><div>{money(b.credit_amount)}</div><div className="text-xs text-slate-500">{b.credit_customer_count.toLocaleString('es-PE')} cuotas</div></td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{b.includes_loan_deductions
                  ? <><div>{money(b.loan_amount)}</div><div className="text-xs text-slate-500">{b.loan_customer_count.toLocaleString('es-PE')} cuotas</div></>
                  : <span className="text-xs text-slate-400">No incluye</span>}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap"><div className="font-semibold">{money(b.total_amount)}</div><div className="text-xs text-slate-500">{b.total_customer_count.toLocaleString('es-PE')} cuotas</div></td>
                <td className="px-3 py-2"><StateBadge closed={b.closed} /></td>
                <td className="px-3 py-2 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  <Button variant="ghost" className="h-8 px-2" title="Descargar TXT" onClick={() => download(b, 'txt')}><FileText size={15} /> TXT</Button>
                  <Button variant="ghost" className="h-8 px-2" title="Descargar Excel" onClick={() => download(b, 'xlsx')}><FileSpreadsheet size={15} /> Excel</Button>
                </td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={8} action={can([UI.periodos], 'add') && <Button variant="secondary" onClick={() => setCreating(true)}><Plus size={15} /> Generar planilla</Button>}>No hay periodos con esos filtros.</EmptyRow>}
            {list.isPending && <SkeletonRows cols={8} />}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['periodo', 'periodos']} />
      </div>

      {creating && <CreateModal onClose={() => setCreating(false)} onCreated={(b) => {
        setCreating(false)
        qc.invalidateQueries({ queryKey: ['deduction-batches'] })
        setParams({ ver: String(b.id) })
      }} />}
      {viewing !== null && <BatchDetail id={viewing} onClose={() => setParams({})} />}
    </>
  )
}

function StateBadge({ closed }: { closed: boolean }) {
  return closed
    ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-600/20 ring-inset"><Lock size={11} /> Cerrado</span>
    : <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-brand-600/20 ring-inset"><LockOpen size={11} /> Abierto</span>
}

function CreateModal({ onClose, onCreated }: { onClose: () => void; onCreated: (b: DeductionBatch) => void }) {
  const qc = useQueryClient()
  const agreements = useAgreements()
  const methods = usePaymentMethods()
  const next = new Date(NOW.getFullYear(), NOW.getMonth() + 1, 1) // como el sistema anterior: el mes siguiente
  const [year, setYear] = useState(String(next.getFullYear()))
  const [month, setMonth] = useState(String(next.getMonth() + 1))
  const [agreementId, setAgreementId] = useState('')
  const [methodId, setMethodId] = useState('1')
  const [includeLoans, setIncludeLoans] = useState(true)
  const save = useStamped(() => api<ApiResponse<DeductionBatch>>('/deduction-batches', {
    method: 'POST', body: { year: Number(year), month: Number(month), agreement_id: Number(agreementId), paymentmethod_id: Number(methodId), include_loans: includeLoans },
  }), () => qc.invalidateQueries({ queryKey: ['deduction-batches'] }), (r) => onCreated(r.data))
  if (save.showing) {
    return <RegisterProgress done={save.done} what="planilla" customer={period({ year: Number(year), month: Number(month) })}
      details={[agreements.data?.find((a) => a.id === Number(agreementId))?.shortname, methods.data?.find((m) => m.id === Number(methodId))?.name,
        save.done && save.data ? money(save.data.data.total_amount) : null].filter((x) => x != null)}
      saving={`Sumando las cuotas del mes de los créditos${includeLoans ? ' y préstamos' : ''}`} opening="Abriendo la planilla…" slowNote={SLOW} />
  }
  return (
    <Modal title="Generar planilla de descuento" open onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancelar</Button>
      <Button type="submit" form="batch-form" disabled={!agreementId}>Generar</Button>
    </>}>
      <form id="batch-form" className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e: FormEvent) => { e.preventDefault(); save.run() }}>
        <div className="sm:col-span-2"><ErrorBox error={save.error} /></div>
        <Field label="Año"><Input type="number" min={2017} max={2100} required value={year} onChange={(e) => setYear(e.target.value)} /></Field>
        <Field label="Mes">
          <Select value={month} onChange={(e) => setMonth(e.target.value)}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Convenio *" className="sm:col-span-2">
          <Select required value={agreementId} onChange={(e) => setAgreementId(e.target.value)} autoFocus>
            <option value="">— Elegir —</option>
            {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname} — {a.name}</option>)}
          </Select>
        </Field>
        <Field label="Forma de pago" className="sm:col-span-2">
          <Select value={methodId} onChange={(e) => setMethodId(e.target.value)}>
            {methods.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        <label className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm sm:col-span-2">
          <input type="checkbox" className="mt-0.5 accent-brand-600" checked={includeLoans} onChange={(e) => setIncludeLoans(e.target.checked)} />
          <span><b className="font-medium">Incluir préstamos personales</b>
            <span className="block text-xs text-slate-500">Suma la cuota del mes de los préstamos aprobados del convenio (sin aplazadas ni rechazados).</span></span>
        </label>
        <p className="text-xs text-slate-500 sm:col-span-2">
          Suma todas las cuotas del mes de los créditos con ese convenio y forma de pago (sin refinanciados ni eliminados).
        </p>
      </form>
    </Modal>
  )
}

function BatchDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const can = useCan()
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [confirm, setConfirm] = useState<'close' | 'delete' | null>(null)
  const batch = useQuery({
    queryKey: ['deduction-batches', id],
    queryFn: () => api<ApiResponse<DeductionBatch>>(`/deduction-batches/${id}`).then((r) => r.data),
  })
  const lines = useQuery({
    queryKey: ['deduction-batches', id, 'lines'],
    queryFn: () => api<ApiList<DeductionLine>>(`/deduction-batches/${id}/lines`).then((r) => r.data),
  })
  const b = batch.data
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (lines.data ?? []).filter((l) => !t || `${l.customer} ${l.dni ?? ''} ${l.codmod ?? ''} ${l.credits.join(' ')} ${(l.loans ?? []).join(' ')}`.toLowerCase().includes(t))
  }, [lines.data, q])

  const invalidate = () => qc.invalidateQueries({ queryKey: ['deduction-batches'] })
  const refresh = useStamped(() => api<ApiResponse<DeductionBatch>>(`/deduction-batches/${id}/refresh`, { method: 'POST' }), invalidate)
  const close = useStamped(() => api<ApiResponse<DeductionBatch>>(`/deduction-batches/${id}/close`, { method: 'POST' }), invalidate)
  const del = useMutation({
    mutationFn: () => api(`/deduction-batches/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Periodo eliminado'); invalidate(); onClose() },
  })

  // Al actualizar o cerrar se ve la animación en lugar de la planilla; después del sello vuelve, ya con los datos nuevos
  const sent = refresh.showing ? refresh : close.showing ? close : null
  if (b && sent) {
    const now = sent.done && sent.data ? sent.data.data : b
    return <RegisterProgress done={sent.done} what={sent === refresh ? 'actualización' : 'cierre'} customer={period(b)}
      details={[b.agreement, b.paymentmethod, ...(sent === refresh && !sent.done ? [] : [money(now.total_amount)])]}
      saving={sent === refresh ? 'Volviendo a sumar las cuotas con los datos actuales' : 'Bloqueando la planilla del mes'}
      opening="Volviendo a la planilla…" slowNote={SLOW} />
  }

  return (
    <Modal wide title={b ? `Planilla ${period(b)} · ${b.agreement}` : 'Planilla de descuento'} open onClose={onClose} footer={b && <>
      {!b.closed && <>
        {can([UI.periodos], 'delete') && <Button variant="ghost" className="mr-auto text-red-600" onClick={() => setConfirm('delete')}><Trash2 size={15} /> Eliminar</Button>}
        {can([UI.periodos], 'edit') && <><Button variant="secondary" onClick={refresh.run} title="Volver a sumar las cuotas con los datos actuales">
          <RefreshCw size={15} /> Actualizar
        </Button>
        <Button variant="secondary" onClick={() => setConfirm('close')}><Lock size={15} /> Cerrar periodo</Button></>}
      </>}
      <Button variant="secondary" onClick={() => download(b, 'txt')}><FileText size={15} /> TXT</Button>
      <Button onClick={() => download(b, 'xlsx')}><FileSpreadsheet size={15} /> Excel</Button>
    </>}>
      <ErrorBox error={batch.error || lines.error || refresh.error || close.error} />
      {!b ? <p className="text-sm text-slate-500">Cargando…</p> : (
        <>
          <div className="mb-4 stat-grid grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Info label="Convenio" value={b.agreement} hint={b.agreement_name} />
            <Info label="Forma de pago" value={b.paymentmethod} />
            <Info label="Créditos" value={money(b.credit_amount)} hint={`${b.credit_customer_count.toLocaleString('es-PE')} cuotas`} />
            <Info label="Préstamos" value={b.includes_loan_deductions ? money(b.loan_amount) : 'No incluye'} hint={b.includes_loan_deductions ? `${b.loan_customer_count.toLocaleString('es-PE')} cuotas` : undefined} />
            <Info label="Total a descontar" value={money(b.total_amount)} strong hint={lines.data ? `${lines.data.length.toLocaleString('es-PE')} socios` : undefined} />
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <StateBadge closed={b.closed} />
            <span>Versión {b.version}{b.updated_at ? ` · actualizada ${new Date(b.updated_at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}` : ''}</span>
          </div>
          <div className="relative mb-2">
            <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
            <Input className="pl-9" placeholder="Buscar socio, DNI, código modular, contrato o préstamo…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-[45vh] overflow-auto rounded-lg border border-slate-200">
            <table className="rtable w-full text-sm">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                <tr><th className="px-3 py-2">Socio</th><th className="px-3 py-2">Contratos</th><th className="px-3 py-2">Préstamos</th>
                  <th className="px-3 py-2 text-right">Créditos</th><th className="px-3 py-2 text-right">Préstamos</th><th className="px-3 py-2 text-right">A descontar</th></tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.customer_id} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">
                      <div>{l.customer}</div>
                      <div className="text-xs text-slate-500">DNI {l.dni ?? '—'}{l.codmod ? ` · Cód. ${l.codmod}` : ''}</div>
                    </td>
                    <td className="px-3 py-1.5 font-mono text-xs text-slate-600">{l.credits.join(', ') || '—'}</td>
                    <td className="px-3 py-1.5 font-mono text-xs text-slate-600">{l.loans?.join(', ') || '—'}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{Number(l.credit_amount) ? money(l.credit_amount!) : '—'}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{Number(l.loan_amount) ? money(l.loan_amount!) : '—'}</td>
                    <td className="px-3 py-1.5 text-right font-medium tabular-nums whitespace-nowrap">{money(l.amount)}</td>
                  </tr>
                ))}
                {lines.data && shown.length === 0 && <EmptyRow cols={6}>{q ? 'Sin resultados.' : 'Este periodo no tiene cuotas.'}</EmptyRow>}
                {lines.isPending && <SkeletonRows cols={6} rows={4} />}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            El detalle y los archivos se calculan con los datos actuales. El TXT usa un formato provisional (código de entidad | código de descuento | cód. modular | DNI | nombre | monto) hasta confirmar el de la entidad.
          </p>
        </>
      )}

      <Modal title="Cerrar periodo" open={confirm === 'close'} onClose={() => setConfirm(null)} footer={<>
        <Button variant="secondary" onClick={() => setConfirm(null)}>Cancelar</Button>
        <Button onClick={() => { setConfirm(null); close.run() }}><Lock size={15} /> Cerrar periodo</Button>
      </>}>
        <p className="text-sm">Una vez cerrado ya no se podrá actualizar ni eliminar este periodo. ¿Continuar?</p>
      </Modal>
      <ConfirmDialog open={confirm === 'delete'} busy={del.isPending} onCancel={() => setConfirm(null)} onConfirm={() => del.mutate()}
        message={b ? `¿Eliminar la planilla de ${period(b)} de ${b.agreement}? Podrás generarla de nuevo.` : ''} />
    </Modal>
  )
}

function Info({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`font-semibold tabular-nums ${strong ? 'text-brand-700' : 'text-slate-900'}`}>{value}</div>
      {hint && <div className="truncate text-xs text-slate-500">{hint}</div>}
    </div>
  )
}
