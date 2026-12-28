import CountUp from '../components/CountUp'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Eye, Plus, Printer, Search, Trash2, X } from 'lucide-react'
import PendingDeletion from '../components/PendingDeletion'
import RegisterProgress from '../components/RegisterProgress'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useStamped } from '../lib/registerProgress'
import { useCan } from '../lib/permissions'
import { UI } from '../lib/permissions'
import { countActive, EmptyRow, ErrorBox, Input, Modal, MoreFilters, PageHeader, Pager, Select, SkeletonRows, useDebounced, Button } from '../components/ui'
import { api } from '../lib/api'
import { useAgreements } from '../lib/catalog'
import { fmtDate, fmtDateTime, money } from '../lib/format'
import type { ApiList, ApiResponse, DeletionPending } from '../lib/types'

const PAGE_SIZE = 25

export interface PLoanRow {
  id: number; code: string | null; doc_number: string | null; customer_id: number | null; customer_name: string | null
  codmod: string | null; agreement: string | null; paymentmethod: string | null; granted_amount: string
  monthly_installment: string; installment_count: number; total_amount: string; paid_amount: string; pending_amount: string
  record_status: string | null; loan_status: string | null; approval_date: string | null; record_date: string | null
  responsible_name: string | null
}
interface PLoanInstallment {
  id: number; num: number; due_date: string; capital_amount: string; interest_amount: string; additional_amount: string
  total_amount: string; amount_to_pay: string; paid_amount: string; paid_date: string | null; status: string | null
  restructured: boolean; active: boolean
}
export interface PLoanPayment {
  id: number; loan_id: number | null; loan_code: string | null; doc_number?: string | null; customer_name?: string | null
  agreement?: string | null; receipt_number: string | null; amount: string; paymentmethod?: string | null
  installments: string | null; status: string | null; note: string | null; record_date: string | null; responsible_name: string | null
}
interface PLoanRestructuring {
  id: number; type: string | null; correlative: string | null; restructured_amount: string; new_amount: string
  installments: string | null; active: boolean; record_date: string | null; responsible_name: string | null
}
interface PLoanDetail extends PLoanRow {
  requested_amount: string; interest_rate: string; interest_type: string | null; interest_total: string; tcea: string | null
  grace_period: number; payment_day: number | null; currency: string; deposit_bank: string | null; deposit_account: string | null
  observation: string | null; is_refinanced: boolean; approver_name: string | null
  deletion_pending: DeletionPending | null
  customer_info: { income: string | null; net_income: string | null; credit_limit: string | null; condition_code: string | null; is_client: boolean | null } | null
  installments: PLoanInstallment[]; payments: PLoanPayment[]; restructurings: PLoanRestructuring[]
}
interface Summary {
  record_statuses: { value: string; count: number }[]; loan_statuses: { value: string; count: number }[]
  active_count: number; active_granted: string; active_pending: string; synced_at: string | null
}

const TONE: Record<string, string> = {
  'En curso': 'bg-emerald-50 text-emerald-700', Rechazado: 'bg-red-50 text-red-700', Pendiente: 'bg-amber-50 text-amber-700',
  'Al día': 'bg-emerald-50 text-emerald-700', Cancelado: 'bg-slate-100 text-slate-600', Pagado: 'bg-slate-100 text-slate-600',
}
export function StatusPill({ value }: { value: string | null }) {
  if (!value) return <span className="text-slate-400">—</span>
  const tone = TONE[value] ?? (/venc|mora|atras/i.test(value) ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-700')
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${tone}`}>{value}</span>
}

export default function PLoans() {
  const agreements = useAgreements()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [agreementId, setAgreementId] = useState('')
  const [recordStatus, setRecordStatus] = useState('')
  const [loanStatus, setLoanStatus] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [params, setParams] = useSearchParams()
  const viewing = params.get('ver') ? Number(params.get('ver')) : null
  const setViewing = (id: number | null) => setParams((p) => { if (id) p.set('ver', String(id)); else p.delete('ver'); return p }, { replace: true })
  const can = useCan()
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1) }

  const summary = useQuery({ queryKey: ['ploans', 'summary'], queryFn: () => api<ApiResponse<Summary>>('/ploans/summary').then((r) => r.data) })
  const list = useQuery({
    queryKey: ['ploans', { q, agreementId, recordStatus, loanStatus, dateFrom, dateTo, page }],
    queryFn: () => api<ApiList<PLoanRow>>('/ploans', {
      query: { q, agreement_id: agreementId, record_status: recordStatus, loan_status: loanStatus, date_from: dateFrom, date_to: dateTo, page, take: PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const s = summary.data
  const pendingCount = s?.record_statuses.find((x) => x.value === 'Pendiente')?.count ?? 0

  return (
    <>
      <PageHeader title="Préstamos personales"
        subtitle={s?.synced_at ? `Copiados del sistema de préstamos el ${fmtDateTime(s.synced_at)}` : undefined}
        actions={can([UI.prestamos], 'add') && <Link to="/prestamos/nuevo"><Button><Plus size={16} /> Nuevo préstamo</Button></Link>} />
      {pendingCount > 0 && recordStatus !== 'Pendiente' && (
        <button onClick={() => reset(setRecordStatus)('Pendiente')}
          className="mb-3 flex w-full items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-sm text-amber-800 hover:bg-amber-100">
          <b>{pendingCount}</b> préstamo{pendingCount === 1 ? '' : 's'} por aprobar · Ver
        </button>
      )}
      {s && (
        <div className="mb-4 stat-grid grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Kpi label="Préstamos vigentes (en curso y aplazados)" value={s.active_count.toLocaleString('es-PE')} />
          <Kpi label="Otorgado (vigentes)" value={money(s.active_granted)} />
          <Kpi label="Por cobrar (vigentes)" value={money(s.active_pending)} />
        </div>
      )}
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative lg:col-span-2">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="DNI, código modular, nombre o código de préstamo…" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
        </div>
        <Select value={recordStatus} onChange={(e) => reset(setRecordStatus)(e.target.value)} aria-label="Estado del registro">
          <option value="">Todos los registros</option>
          {s?.record_statuses.map((x) => <option key={x.value} value={x.value}>{x.value} ({x.count})</option>)}
        </Select>
        <MoreFilters active={countActive(agreementId, loanStatus, dateFrom, dateTo)}>
          <Select value={loanStatus} onChange={(e) => reset(setLoanStatus)(e.target.value)} aria-label="Estado del préstamo">
            <option value="">Todos los estados de préstamo</option>
            {s?.loan_statuses.map((x) => <option key={x.value} value={x.value}>{x.value} ({x.count})</option>)}
          </Select>
          <Select value={agreementId} onChange={(e) => reset(setAgreementId)(e.target.value)} aria-label="Convenio">
            <option value="">Todos los convenios</option>
            {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname}</option>)}
          </Select>
          <div className="flex gap-1">
            <Input type="date" value={dateFrom} onChange={(e) => reset(setDateFrom)(e.target.value)} aria-label="Aprobado desde" />
            <Input type="date" value={dateTo} onChange={(e) => reset(setDateTo)(e.target.value)} aria-label="Aprobado hasta" />
          </div>
        </MoreFilters>
      </div>
      <ErrorBox error={list.error} />
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">DNI</th><th className="px-3 py-2">Cliente</th><th className="px-3 py-2">Convenio</th>
              <th className="px-3 py-2">Código</th><th className="px-3 py-2 text-right">Otorgado</th><th className="px-3 py-2 text-right">Cuota</th>
              <th className="px-3 py-2 text-right">Pagado</th><th className="px-3 py-2 text-right">Pendiente</th>
              <th className="px-3 py-2">Aprobado</th><th className="px-3 py-2">Registro</th><th className="px-3 py-2">Préstamo</th><th className="w-10" />
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.data?.data.map((l) => (
              <tr key={l.id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => setViewing(l.id)}>
                <td className="px-3 py-2 font-mono text-xs">{l.doc_number ?? '—'}</td>
                <td className="px-3 py-2">{l.customer_name ?? <span className="text-slate-400">No vinculado</span>}</td>
                <td className="px-3 py-2 text-xs">{l.agreement ?? '—'}</td>
                <td className="px-3 py-2 font-mono text-xs">{l.code ?? '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(l.granted_amount)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(l.monthly_installment)}<span className="text-xs text-slate-400"> ×{l.installment_count}</span></td>
                <td className="px-3 py-2 text-right tabular-nums">{money(l.paid_amount)}</td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">{money(l.pending_amount)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{l.approval_date ? fmtDate(l.approval_date) : '—'}</td>
                <td className="px-3 py-2"><StatusPill value={l.record_status} /></td>
                <td className="px-3 py-2"><StatusPill value={l.loan_status} /></td>
                <td className="px-3 py-2 text-slate-400"><Eye size={15} /></td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={12}>No hay préstamos con esos filtros.</EmptyRow>}
            {list.isPending && <SkeletonRows cols={12} />}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['préstamo', 'préstamos']} />
      </div>
      {viewing !== null && <PLoanView id={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-surface px-4 py-3 shadow-card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-0.5 text-lg font-semibold sm:text-xl text-slate-900 tabular-nums"><CountUp text={value} /></div>
    </div>
  )
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="font-medium">{children ?? '—'}</dd></div>
}

export function PLoanView({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient()
  const can = useCan()
  const q = useQuery({ queryKey: ['ploans', 'detail', id], queryFn: () => api<ApiResponse<PLoanDetail>>(`/ploans/${id}`).then((r) => r.data) })
  const d = q.data
  const th = 'px-2 py-1.5'
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  // Al aprobar o rechazar se ve la animación en lugar de la ficha; después del sello vuelve la ficha ya actualizada
  const decide = (verb: 'approve' | 'reject') => api(`/ploans/${id}/${verb}`, { method: 'POST', body: { note: note.trim() || null } })
  const decided = () => {
    setRejecting(false); setNote('')
    qc.invalidateQueries({ queryKey: ['ploans'] })
  }
  const approve = useStamped(() => decide('approve'), decided)
  const reject = useStamped(() => decide('reject'), decided)
  const [deleting, setDeleting] = useState(false)
  const [reason, setReason] = useState('')
  const del = useStamped(() => api(`/ploans/${id}/delete`, { method: 'POST', body: { reason: reason.trim() } }), () => {
    setDeleting(false); setReason('')
    qc.invalidateQueries({ queryKey: ['ploans'] })
    qc.invalidateQueries({ queryKey: ['admin'] })
  })
  const pending = d?.record_status === 'Pendiente' && !d.deletion_pending && can([UI.prestamos], 'edit')
  // Solo préstamos sin cobros y sin otra solicitud en curso
  // Si no se puede eliminar, el botón se ve deshabilitado y dice por qué (en lugar de no aparecer)
  const deleteBlock = !d || d.deletion_pending ? null
    : !can([UI.prestamos], 'delete') ? 'Tu rol no tiene permiso «eliminar» en Gestión de préstamos (se da en Administración › Roles y permisos)'
    : Number(d.paid_amount) > 0 ? `Tiene pagos registrados (${money(d.paid_amount)}): no se puede eliminar un préstamo con cobros`
    : ''
  const canDelete = deleteBlock === ''
  const footer = deleting ? (
    <>
      <Button variant="secondary" onClick={() => setDeleting(false)}>Volver</Button>
      <Button variant="danger" onClick={del.run} disabled={reason.trim().length < 3}>
        <Trash2 size={15} /> Pedir eliminación
      </Button>
    </>
  ) : (
    <>
      {d?.code && !rejecting && (
        <Link to={`/prestamos/${id}/recibo`} target="_blank" className={deleteBlock === null ? 'mr-auto' : ''}>
          <Button variant="secondary"><Printer size={15} /> Recibo de egreso</Button>
        </Link>
      )}
      {deleteBlock !== null && !rejecting && (
        <span className="mr-auto" title={deleteBlock || 'Pedir que un administrador elimine este préstamo'}>
          <Button variant="secondary" disabled={!canDelete} onClick={() => setDeleting(true)}><Trash2 size={15} /> Eliminar</Button>
        </span>
      )}
      {pending && !rejecting && <>
        <Button variant="secondary" onClick={() => { approve.reset(); setRejecting(true) }}><X size={15} /> Rechazar</Button>
        <Button onClick={approve.run}><Check size={15} /> Aprobar</Button>
      </>}
      {pending && rejecting && <>
        <Button variant="secondary" onClick={() => { reject.reset(); setRejecting(false) }}>Volver</Button>
        <Button onClick={reject.run} disabled={note.trim().length < 3}>Confirmar rechazo</Button>
      </>}
      <Button variant="secondary" onClick={onClose}>Cerrar</Button>
    </>
  )
  if (d && (approve.showing || reject.showing)) {
    const ok = approve.showing
    return (
      <RegisterProgress done={ok ? approve.done : reject.done} what={ok ? 'aprobación' : 'rechazar préstamo'} customer={d.customer_name ?? 'Cliente no vinculado'}
        details={[money(d.granted_amount), `${d.installment_count} ${d.installment_count === 1 ? 'cuota' : 'cuotas'} de ${money(d.monthly_installment)}`]}
        saving={ok ? 'Generando el cronograma de pagos' : 'Guardando el motivo del rechazo'}
        opening={ok ? 'Cronograma generado · abriendo el préstamo…' : 'Volviendo al préstamo…'} />
    )
  }
  if (d && del.showing) {
    return <RegisterProgress done={del.done} what="solicitud" code={`Préstamo ${d.code ?? `#${d.id}`}`} customer={d.customer_name ?? 'Cliente no vinculado'}
      details={['Eliminar préstamo', money(d.granted_amount)]}
      saving="Avisando a los administradores" opening="Un administrador debe aprobarla; mientras tanto sigue igual" />
  }
  return (
    <Modal wide open title={d ? `Préstamo ${d.code ?? `#${d.id}`}` : 'Préstamo'} onClose={onClose} footer={footer}>
      <ErrorBox error={q.error} />
      <ErrorBox error={approve.error ?? reject.error} />
      <ErrorBox error={del.error} />
      {d?.deletion_pending && <div className="mb-3"><PendingDeletion p={d.deletion_pending} what="Eliminación del préstamo" /></div>}
      {deleting && (
        <div className="mb-3 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          <p>Se enviará una solicitud para eliminar este préstamo. Un administrador la aprueba o rechaza en <b>Registros eliminados</b>;
            al aprobarse, el préstamo y su cronograma dejan de contar (queda el registro de quién lo pidió y por qué).</p>
          <Input autoFocus placeholder="Motivo (obligatorio): mal ingresado, duplicado, el socio desistió…" value={reason}
            onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </div>
      )}
      {pending && rejecting && (
        <div className="mb-3"><Input autoFocus placeholder="Motivo del rechazo (obligatorio)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></div>
      )}
      {!d ? <p className="text-sm text-slate-500">Cargando…</p> : (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold">{d.customer_name ?? 'Cliente no vinculado'}</span>
            <span className="font-mono text-xs text-slate-500">DNI {d.doc_number ?? '—'}{d.codmod ? ` · CODMOD ${d.codmod}` : ''}</span>
            <StatusPill value={d.record_status} /><StatusPill value={d.loan_status} />
            {d.is_refinanced && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">Refinanciado</span>}
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Item label="Monto otorgado">{money(d.granted_amount)}</Item>
            <Item label={`Interés (${d.interest_type ?? 'simple'})`}>{Number(d.interest_rate)}% · {money(d.interest_total)}</Item>
            <Item label="Cuotas">{d.installment_count} × {money(d.monthly_installment)}</Item>
            <Item label="Total a pagar">{money(d.total_amount)}</Item>
            <Item label="Pagado">{money(d.paid_amount)}</Item>
            <Item label="Pendiente">{money(d.pending_amount)}</Item>
            <Item label="Convenio · mod. pago">{d.agreement ?? '—'} · {d.paymentmethod ?? '—'}</Item>
            <Item label="Día de pago · gracia">{d.payment_day ?? '—'} · {d.grace_period} mes(es)</Item>
            <Item label="Aprobado">{d.approval_date ? fmtDateTime(d.approval_date) : '—'}{d.approver_name ? ` · ${d.approver_name}` : ''}</Item>
            <Item label="Registrado por">{d.responsible_name}</Item>
            <Item label="Desembolso">{d.deposit_bank ? `${d.deposit_bank} ${d.deposit_account ?? ''}` : '—'}</Item>
            {d.customer_info && <Item label="Ingresos · neto · límite">{money(d.customer_info.income)} · {money(d.customer_info.net_income)} · {money(d.customer_info.credit_limit)}</Item>}
            {d.observation && <div className="col-span-full"><dt className="text-xs text-slate-500">Observaciones</dt><dd>{d.observation}</dd></div>}
          </dl>

          <section>
            <h3 className="mb-1.5 text-sm font-semibold">Cronograma</h3>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="rtable w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                  <tr><th className={th}>Nº</th><th className={th}>Vence</th><th className={`${th} text-right`}>Capital</th><th className={`${th} text-right`}>Interés</th>
                    <th className={`${th} text-right`}>Adicional</th><th className={`${th} text-right`}>Pagado</th><th className={`${th} text-right`}>Saldo</th><th className={th}>Estado</th></tr>
                </thead>
                <tbody>
                  {d.installments.map((i) => (
                    <tr key={i.id} className={`border-t border-slate-100 ${i.active ? '' : 'text-slate-400 line-through'}`}>
                      <td className={th}><span className="font-medium sm:hidden">Cuota </span>{i.num}</td><td className={`${th} whitespace-nowrap`}>{fmtDate(i.due_date)}</td>
                      <td className={`${th} text-right tabular-nums`}>{money(i.capital_amount)}</td><td className={`${th} text-right tabular-nums`}>{money(i.interest_amount)}</td>
                      <td className={`${th} text-right tabular-nums`}>{Number(i.additional_amount) ? money(i.additional_amount) : '—'}</td>
                      <td className={`${th} text-right tabular-nums`}>{money(i.paid_amount)}</td><td className={`${th} text-right font-medium tabular-nums`}>{money(i.amount_to_pay)}</td>
                      <td className={th}><StatusPill value={i.status} />{i.restructured && <span className="ml-1 text-xs text-violet-600">reestr.</span>}</td>
                    </tr>
                  ))}
                  {!d.installments.length && <tr><td colSpan={8} className="px-2 py-3 text-center text-slate-500">Sin cuotas (aún no aprobado o rechazado).</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          {d.payments.length > 0 && (
            <section>
              <h3 className="mb-1.5 text-sm font-semibold">Pagos</h3>
              <table className="rtable w-full rounded-md border border-slate-200 text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                  <tr><th className={th}>Fecha</th><th className={th}>Recibo</th><th className={th}>Cuotas</th><th className={th}>Modo</th><th className={`${th} text-right`}>Monto</th><th className={th}>Estado</th></tr>
                </thead>
                <tbody>
                  {d.payments.map((p) => (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className={`${th} whitespace-nowrap`}>{p.record_date ? fmtDate(p.record_date) : '—'}</td><td className={`${th} font-mono text-xs`}>{p.receipt_number ?? '—'}</td>
                      <td className={th}>{p.installments ?? '—'}</td><td className={th}>{p.paymentmethod ?? '—'}</td>
                      <td className={`${th} text-right tabular-nums`}>{money(p.amount)}</td><td className={th}><StatusPill value={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {d.restructurings.length > 0 && (
            <section>
              <h3 className="mb-1.5 text-sm font-semibold">Reestructuraciones</h3>
              <table className="rtable w-full rounded-md border border-slate-200 text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                  <tr><th className={th}>Fecha</th><th className={th}>Tipo</th><th className={th}>Cuotas</th><th className={`${th} text-right`}>Monto</th><th className={`${th} text-right`}>Nuevo monto</th><th className={th}>Por</th></tr>
                </thead>
                <tbody>
                  {d.restructurings.map((r) => (
                    <tr key={r.id} className={`border-t border-slate-100 ${r.active ? '' : 'text-slate-400'}`}>
                      <td className={`${th} whitespace-nowrap`}>{r.record_date ? fmtDate(r.record_date) : '—'}</td><td className={th}>{r.type ?? '—'}</td>
                      <td className={th}>{r.installments ?? '—'}</td><td className={`${th} text-right tabular-nums`}>{money(r.restructured_amount)}</td>
                      <td className={`${th} text-right tabular-nums`}>{money(r.new_amount)}</td><td className={th}>{r.responsible_name ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}
    </Modal>
  )
}
