import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileCheck2, FileText, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtDate, htmlToText, money } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { useStamped } from '../lib/registerProgress'
import type { ApiResponse, Credit, CreditStatus, SaleLine } from '../lib/types'
import PendingDeletion from './PendingDeletion'
import RegisterProgress from './RegisterProgress'
import { Button, ErrorBox, Field, Input, Modal } from './ui'

export function CreditStatusBadge({ status, overdue }: { status: CreditStatus; overdue: number }) {
  if (status === 'PAID') return <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">Cancelado</span>
  if (status === 'REFINANCED') return <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">Refinanciado</span>
  if (overdue > 0) return <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-red-700">{overdue} cuota{overdue > 1 ? 's' : ''} vencida{overdue > 1 ? 's' : ''}</span>
  return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Al día</span>
}

const FREQ: Record<string, string> = { M: 'Mensual', B: 'Quincenal', W: 'Semanal', D: 'Diaria' }

export function SaleLines({ lines, onOpenCredit }: { lines: SaleLine[]; onOpenCredit?: (id: number) => void }) {
  return (
    <table className="w-full rounded-md border border-slate-200">
      <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        <tr><th className="px-2 py-1.5">Producto</th><th className="px-2 py-1.5 text-right">Cant.</th><th className="px-2 py-1.5 text-right">Precio</th><th className="px-2 py-1.5 text-right">Total</th></tr>
      </thead>
      <tbody>
        {lines.map((l, i) => (
          <tr key={i} className="border-t border-slate-100 align-top">
            <td className="px-2 py-1.5">
              <span className="font-mono text-xs text-slate-500">{l.product_code}</span> {l.description}
              {l.refinanced_credit_id && (
                <div className="text-xs text-sky-700">
                  Saldo refinanciado del crédito{' '}
                  {onOpenCredit ? <button type="button" className="underline" onClick={() => onOpenCredit(l.refinanced_credit_id!)}>#{l.refinanced_credit_id}</button> : `#${l.refinanced_credit_id}`}
                </div>
              )}
              {l.units.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {l.units.map((u, k) => <span key={k} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">{Object.values(u).join(' / ')}</span>)}
                </div>
              )}
            </td>
            <td className="px-2 py-1.5 text-right tabular-nums">{l.quantity}</td>
            <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{money(l.price)}</td>
            <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">{money(l.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function CreditDetail({ id, onClose, onOpen }: { id: number; onClose: () => void; onOpen: (id: number) => void }) {
  const q = useQuery({ queryKey: ['credit', id], queryFn: () => api<ApiResponse<Credit>>(`/credits/${id}`).then((r) => r.data) })
  const [tab, setTab] = useState<'cuotas' | 'pagos' | 'productos'>('cuotas')
  const c = q.data
  const note = htmlToText(c?.note)
  const can = useCan()
  const [deleting, setDeleting] = useState(false)

  return (
    <Modal wide="xl" open title={c ? `Crédito #${c.id} · Contrato ${c.contract}` : `Crédito #${id}`} onClose={onClose}
      footer={<>
        {c && !c.pending_deletion && can([UI.creditos], 'delete') && (
          <Button variant="secondary" className="mr-auto !text-red-600" onClick={() => setDeleting(true)}><Trash2 size={16} /> Solicitar eliminación</Button>
        )}
        {c?.status === 'PAID' && (
          <Link to={`/creditos/${id}/no-adeudo`}><Button variant="secondary"><FileCheck2 size={16} /> Carta de no adeudo</Button></Link>
        )}
        <Link to={`/creditos/${id}/reporte`}><Button variant="secondary"><FileText size={16} /> Reporte / PDF</Button></Link>
        <Button variant="secondary" onClick={onClose}>Cerrar</Button>
      </>}>
      <ErrorBox error={q.error} />
      {!c ? <p className="text-sm text-slate-500">Cargando…</p> : (
        <div className="space-y-4 text-sm">
          {c.pending_deletion && <PendingDeletion p={c.pending_deletion} what="Eliminación del contrato" />}
          {c.ploans?.length > 0 && (
            <div className={`rounded-lg border px-3 py-2 ${c.ploans.some((x) => x.overdue > 0) ? 'border-red-200 bg-red-50 text-red-900' : 'border-violet-200 bg-violet-50 text-violet-900'}`}>
              <p className="font-medium">El socio también tiene {c.ploans.length === 1 ? 'un préstamo personal' : `${c.ploans.length} préstamos personales`} con saldo · debe {money(c.ploans.reduce((t, x) => t + Number(x.debt), 0))}</p>
              <ul className="mt-1 space-y-0.5 text-xs">
                {c.ploans.map((x) => (
                  <li key={x.id}>
                    <Link to={`/prestamos?ver=${x.id}`} target="_blank" className="font-mono underline">PP {x.code ?? x.id}</Link>
                    {' '}· {x.status} · saldo {money(x.debt)}
                    {x.overdue > 0 ? <b> · {x.overdue} cuota{x.overdue === 1 ? '' : 's'} vencida{x.overdue === 1 ? '' : 's'}</b>
                      : x.next_due ? ` · próxima cuota ${fmtDate(x.next_due)}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* En PC: datos a la izquierda y cronograma, pagos y productos a la derecha. En pantallas angostas, uno debajo del otro. */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-6">
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <CreditStatusBadge status={c.status} overdue={c.overdue_count} />
                {c.refinanced_into && (
                  <span className="text-xs text-sky-700">Su saldo pasó al <button type="button" className="underline" onClick={() => onOpen(c.refinanced_into!)}>crédito #{c.refinanced_into}</button></span>
                )}
                {c.refinances.length > 0 && (
                  <span className="text-xs text-sky-700">Refinancia {c.refinances.map((r) => <button key={r} type="button" className="mr-1 underline max-sm:px-1.5 max-sm:py-2" onClick={() => onOpen(r)}>#{r}</button>)}</span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-md bg-slate-50 p-3 text-center">
                <div><div className="text-xs text-slate-500">Monto</div><div className="text-base font-semibold tabular-nums">{money(c.amount)}</div></div>
                <div><div className="text-xs text-slate-500">Pagado</div><div className="text-base font-semibold text-brand-700 tabular-nums">{money(c.paid_amount)}</div></div>
                <div><div className="text-xs text-slate-500">Saldo</div><div className={`text-base font-semibold tabular-nums ${c.overdue_count ? 'text-red-700' : ''}`}>{money(c.debt)}</div></div>
              </div>

              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2 lg:gap-y-4">
                <div className="col-span-2"><dt className="text-xs text-slate-500">Cliente</dt>
                  <dd className="font-medium">{c.cus_name}</dd>
                  <dd className="text-xs text-slate-500">DNI {c.cus_idn ?? '—'}{c.cus_codmod ? ` · Cód. modular ${c.cus_codmod}` : ''}{c.cus_phone ? ` · Cel. ${c.cus_phone}` : ''}</dd>
                </div>
                <div><dt className="text-xs text-slate-500">Fecha</dt><dd className="font-medium">{fmtDate(c.date)}</dd></div>
                <div><dt className="text-xs text-slate-500">Convenio · forma de pago</dt><dd className="font-medium">{c.agreement ?? '—'} · {c.paymentmethod}</dd></div>
                <div><dt className="text-xs text-slate-500">Cuotas</dt><dd className="font-medium">{c.num_installments} × {money(c.installment_amount)} · {FREQ[c.payment_frequency ?? ''] ?? '—'}</dd></div>
                <div><dt className="text-xs text-slate-500">Tienda · vendedor</dt><dd className="font-medium">{c.store_name} · {c.salesman ?? '—'}</dd></div>
                {c.workcenter && <div className="col-span-2"><dt className="text-xs text-slate-500">Centro de trabajo</dt><dd>{c.workcenter}</dd></div>}
                <div><dt className="text-xs text-slate-500">Registrado por</dt><dd>{c.add_by ?? '—'} · {fmtDate(c.add_time)}</dd></div>
                {note && <div className="col-span-full"><dt className="text-xs text-slate-500">Nota</dt><dd className="whitespace-pre-line">{note}</dd></div>}
              </dl>
            </div>

            <div className="min-w-0 space-y-4 lg:border-l lg:border-slate-200 lg:pl-6">
              <div className="flex gap-1 border-b border-slate-200">
                {([['cuotas', `Cronograma (${c.installments.length})`], ['pagos', `Pagos (${c.payments.length})`], ['productos', `Productos (${c.lines.length})`]] as const).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setTab(k)}
                    className={`-mb-px border-b-2 px-3 py-1.5 text-sm max-sm:flex-auto max-sm:px-1 max-sm:whitespace-nowrap max-sm:py-2.5 max-sm:text-[13px] ${tab === k ? 'border-brand-600 font-medium text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>{label}</button>
                ))}
              </div>

              {tab === 'cuotas' && (
                <div className="max-h-80 overflow-y-auto lg:max-h-[max(20rem,calc(100dvh-20rem))] rounded-md border border-slate-200">
                  <table className="w-full max-sm:text-xs [&_td]:max-sm:px-1.5 [&_td]:max-sm:py-1.5 [&_th]:max-sm:px-1.5 [&_th]:max-sm:text-[10px]">
                    <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase text-slate-500">
                      <tr><th className="px-2 py-1.5">Nº</th><th className="px-2 py-1.5">Vence</th><th className="px-2 py-1.5 text-right">Cuota</th><th className="px-2 py-1.5 text-right">Pagado</th><th className="px-2 py-1.5 text-right">Saldo</th><th className="px-2 py-1.5 max-sm:hidden" /></tr>
                    </thead>
                    <tbody>
                      {c.installments.map((i) => (
                        <tr key={i.id} className={`border-t border-slate-100 ${i.overdue ? 'bg-red-50/60' : ''}`}>
                          <td className="px-2 py-1 tabular-nums">{i.num}</td>
                          <td className="px-2 py-1 whitespace-nowrap">{fmtDate(i.date)}
                            {(i.additional || i.closed || i.overdue) && (
                              <div className="text-[10px] text-slate-500 sm:hidden">
                                {[i.additional && 'adicional', i.closed ? 'cerrada' : i.overdue && 'vencida'].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-1 text-right tabular-nums">{money(i.amount)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{Number(i.paid_amount) ? money(i.paid_amount) : '—'}</td>
                          <td className={`px-2 py-1 text-right tabular-nums ${i.overdue ? 'font-medium text-red-700' : ''}`}>{Number(i.debt) ? money(i.debt) : '—'}</td>
                          <td className="px-2 py-1 text-xs whitespace-nowrap text-slate-500 max-sm:hidden">
                            {i.additional && <span className="mr-1 rounded bg-slate-100 px-1">adicional</span>}
                            {i.closed ? 'cerrada' : i.overdue ? <span className="text-red-700">vencida</span> : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'pagos' && (
                c.payments.length === 0 ? <p className="py-4 text-center text-slate-500">Sin pagos registrados.</p> : (
                  <div className="max-h-80 overflow-y-auto lg:max-h-[max(20rem,calc(100dvh-20rem))] rounded-md border border-slate-200">
                    <table className="w-full max-sm:text-xs [&_td]:max-sm:px-1.5 [&_td]:max-sm:py-1.5 [&_th]:max-sm:px-1.5 [&_th]:max-sm:text-[10px]">
                      <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase text-slate-500">
                        <tr><th className="px-2 py-1.5">Fecha</th><th className="px-2 py-1.5">Cuota</th><th className="px-2 py-1.5">Forma</th><th className="px-2 py-1.5 text-right">Monto</th><th className="px-2 py-1.5 max-sm:hidden">Nota</th></tr>
                      </thead>
                      <tbody>
                        {c.payments.map((p) => (
                          <tr key={p.id} className="border-t border-slate-100">
                            <td className="px-2 py-1 whitespace-nowrap">{fmtDate(p.date)}</td>
                            <td className="px-2 py-1">{p.installment_num ?? 'Inicial'}</td>
                            <td className="px-2 py-1 text-xs">{p.method}{p.note && <div className="text-[10px] break-words text-slate-500 sm:hidden">{htmlToText(p.note)}</div>}</td>
                            <td className="px-2 py-1 text-right tabular-nums">{money(p.amount)}</td>
                            <td className="px-2 py-1 text-xs text-slate-500 max-sm:hidden">{htmlToText(p.note)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {tab === 'productos' && <SaleLines lines={c.lines} onOpenCredit={onOpen} />}
            </div>
          </div>
        </div>
      )}
      {deleting && c && <DeleteContractDialog credit={c} onClose={() => setDeleting(false)} />}
    </Modal>
  )
}

/** Pide eliminar un contrato sin pagos: queda pendiente hasta que un administrador lo apruebe. */
function DeleteContractDialog({ credit, onClose }: { credit: Credit; onClose: () => void }) {
  const qc = useQueryClient()
  const [reason, setReason] = useState('')
  const del = useStamped(() => api(`/credits/${credit.id}/delete`, { method: 'POST', body: { reason: reason.trim() } }), () => {
    for (const k of ['credit', 'admin']) qc.invalidateQueries({ queryKey: [k] })
  }, onClose)
  if (del.showing) {
    return <RegisterProgress done={del.done} what="solicitud" code={`Contrato ${credit.contract}`} customer={credit.cus_name}
      details={['Eliminar contrato', money(credit.amount)]}
      saving="Avisando a los administradores" opening="Un administrador debe aprobarla; mientras tanto sigue igual" />
  }
  return (
    <Modal open title={`Solicitar eliminación del contrato ${credit.contract}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button variant="danger" disabled={reason.trim().length < 3} onClick={del.run}>Enviar solicitud</Button></>}>
      <div className="space-y-3 text-sm">
        <ErrorBox error={del.error} />
        <p>La solicitud queda <strong>pendiente</strong> hasta que un administrador la apruebe o rechace en Registros eliminados.
          Mientras tanto el contrato sigue igual.</p>
        <p>Si se aprueba, se deshace el contrato de <strong>{credit.cus_name}</strong> por <strong>{money(credit.amount)}</strong>:</p>
        <ul className="list-disc space-y-1 pl-5 text-slate-600">
          <li>Los productos vuelven al stock de la tienda y los equipos con serie quedan disponibles.</li>
          {credit.refinances.length > 0 && <li>Los créditos que refinanciaba vuelven a quedar abiertos con su saldo.</li>}
          {Number(credit.downpayment) > 0 && <li>Se anula la cuota inicial de {money(credit.downpayment)}.</li>}
          <li>El número {credit.contract} queda libre para registrarlo de nuevo.</li>
          <li>Queda en el historial de Registros eliminados, con quién lo pidió, quién lo aprobó y el motivo.</li>
        </ul>
        <p className="text-slate-600">No se puede eliminar si ya tiene pagos o descuentos de cuotas.</p>
        <Field label="Motivo *">
          <Input autoFocus maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: registrado con el socio equivocado" />
        </Field>
      </div>
    </Modal>
  )
}
