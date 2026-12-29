import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Camera, CheckCircle2, ChevronRight, FileSignature, FileText, FileUp, PencilLine, Plus, Printer, QrCode, RefreshCw, Save, Search, Trash2, XCircle } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import RegisterProgress from '../components/RegisterProgress'
import { Button, ErrorBox, Field, Input, Modal, PageHeader, Select, modalIsOpen, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate, fmtDateTime, money } from '../lib/format'
import { useCanGo } from '../lib/menuConfig'
import { cameraAvailable, isPdf, readQr, readQrFrame } from '../lib/qr'
import { useStamped } from '../lib/registerProgress'
import { toast } from '../lib/toast'

/*
 * Créditos › Evaluación crediticia: socio por DNI (créditos vigentes) + boleta MINEDU leída por su QR
 * (el usuario escribe el captcha del MINEDU) → liquidez con las reglas de la app de asesores.
 */

export type Concept = { concepto: string; monto: string }
export interface Boleta {
  origen?: string // «manual» si se escribió a mano
  periodo: string; dni: string; apellidos: string; nombres: string; ugel: string; region: string; cargo: string
  centro_trabajo: string; tipo_servidor: string; regimen_ley: string; situacion: string; entidad_bancaria: string
  ingresos: Concept[]; descuentos: Concept[]
  total_ingresos: string; total_descuentos: string; neto_pagar: string
}
interface OpenCredit { id: number; contract: string; agreement: string | null; date: string; amount: string; debt: string; installment_amount: string | null; next_installment_date: string | null; progress: CreditProgress | null }
interface CreditProgress {
  store: string | null; salesman: string | null; paymentmethod: string | null; financed: string; installments: number; pending: number; carried: number
  paid_amount: string; overdue_count: number; overdue_amount: string; overdue_since: string | null; last_installment_date: string | null
  last_payment_date: string | null; last_payment_amount: string | null
}
interface CreditRecord { total: number; open: number; paid: number; refinanced: number; since: string | null; last_payment_date: string | null; last_payment_amount: string | null }
interface LoanBrief { id: number; code: string | null; status: string | null; debt: string; monthly: string; overdue: number; next_due: string | null }
export interface EvalRow { id: number; period: string; status: Status; capacity: string; cb_discount: string; available: string; system_quota: string; note: string | null; add_by: string | null; add_time: string }
interface CustomerEval {
  dni: string
  customer: {
    id: number; name: string; agreement: string | null; workcenter: string | null; workcenter_place: string | null; appointment: string | null
    condition: string | null; modular_code: string | null; income: string | null; net_income: string | null; credit_limit: string | null
    phones: string[]; email: string | null; birthday: string | null; age: number | null; address: string | null; place: string | null
  } | null
  credits: OpenCredit[]; system_quota: string; total_debt: string; history: EvalRow[]
  record: CreditRecord | null; loans: LoanBrief[]
}
export type Status = 'APROBADO' | 'REDUCIR' | 'SIN_LIQUIDEZ'
export type Line = { concepto: string; monto: string; motivo: string }
export interface Result {
  status: Status
  checks: { dni_match: boolean; boleta_dni: string; age_months: number | null; old: boolean; situacion: string | null; quota_diff: string }
  system_quota: string; priority_mode: boolean; subtract_ignored: boolean
  total_income: string; excluded_income: string; valid_income: string; legal_discounts: string; net_after_legal: string
  base_capacity: string; prior_discounts: string; ignored_discounts: string; total_discounts: string; cb_discount: string
  capacity: string; available: string; committed: string; committed_source: 'boleta' | 'sistema'
  lines: { excluded: Line[]; legal: Line[]; prior: Line[]; ignored: Line[]; cb: Line[] }
}

const STATUS: Record<Status, { label: string; cls: string; icon: ReactNode }> = {
  APROBADO: { label: 'Aprobado: tiene liquidez', cls: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200', icon: <CheckCircle2 size={22} /> },
  REDUCIR: { label: 'Solo reduciendo la cuota', cls: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-800', icon: <AlertTriangle size={22} /> },
  SIN_LIQUIDEZ: { label: 'Sin liquidez', cls: 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200', icon: <XCircle size={22} /> },
}
/** Evaluación guardada: `result` es el de ese día, con la cuota y la fecha de entonces. */
export interface SavedEval extends EvalRow { dni: string; customer_name: string; ugel: string; priority_mode: boolean; subtract_ignored: boolean; boleta: Boleta; result: Result; plan: SavedPlan | null }
/** Crédito propuesto al guardar, con los montos de ese día. Las evaluaciones antiguas no lo tienen. */
export interface SavedPlan {
  amount: string; discount: string; net: string; months: number; refinance: boolean; carried: string; total: string; quota: string; limit: string; fits: boolean
  credits: { contract: string; debt: string; installment_amount: string }[]
}
type ListRow = EvalRow & { dni: string; customer_name: string; can_delete: boolean }

export const STATUS_SHORT: Record<Status, string> = { APROBADO: 'Aprobado', REDUCIR: 'Reducir cuota', SIN_LIQUIDEZ: 'Sin liquidez' }


const isDni = (v: string) => /^\d{8}$/.test(v)
export const isManual = (b: Boleta) => b.origen === 'manual'
export const useSavedEval = (id: number) => useQuery({
  queryKey: ['credit-evaluation', id], enabled: id > 0, staleTime: Infinity,
  queryFn: () => api<{ data: SavedEval }>(`/credit-evaluations/${id}`).then((r) => r.data),
})

export default function CreditEvaluation() {
  const qc = useQueryClient()
  const [sp, setSp] = useSearchParams()
  const dni = sp.get('dni') ?? ''
  const savedId = Number(sp.get('ev')) || 0 // evaluación guardada que se está viendo
  const [dniInput, setDniInput] = useState(dni)
  const [read, setRead] = useState<Boleta | null>(null)
  const [pdf, setPdf] = useState<string | null>(null)
  const [livePriority, setPriority] = useState(true)
  const [liveSubtract, setSubtract] = useState(true)
  const [note, setNote] = useState('')
  const [plan, setPlan] = useState<Plan | null>(null) // lo simulado: se guarda con la evaluación y pasa al contrato
  const resultRef = useRef<HTMLDivElement>(null)
  const canGo = useCanGo()

  const saved = useSavedEval(savedId)
  const viewing = savedId > 0
  const boleta = viewing ? saved.data?.boleta ?? null : read
  const priority = viewing ? saved.data?.priority_mode ?? true : livePriority
  const subtract = viewing ? saved.data?.subtract_ignored ?? false : liveSubtract

  const cust = useQuery({
    queryKey: ['credit-eval', dni],
    queryFn: () => api<{ data: CustomerEval }>('/credit-eval/customer', { query: { dni } }).then((r) => r.data),
    enabled: isDni(dni),
  })
  const preview = useQuery({
    queryKey: ['credit-eval-preview', dni, read, priority, subtract],
    queryFn: () => api<{ data: Result }>('/credit-eval/preview', { method: 'POST', body: { dni, boleta: read, priority_mode: priority, subtract_ignored: subtract } }).then((r) => r.data),
    enabled: !viewing && !!read && isDni(dni),
    placeholderData: (prev, q) => (q?.queryKey[1] === dni && q?.queryKey[2] === read ? prev : undefined), // al cambiar una opción no parpadea
  })
  const result = viewing ? saved.data?.result : preview.data
  const save = useStamped(
    () => api<{ data: { id: number } }>('/credit-evaluations', { method: 'POST', body: { dni, boleta: read, priority_mode: priority, subtract_ignored: subtract, note: note.trim() || null, plan: plan && { amount: plan.amount, months: plan.n, refinance: plan.refi } } }),
    (r) => {
      setSp({ dni, ev: String(r.data.id) }, { replace: true })
      qc.invalidateQueries({ queryKey: ['credit-eval', dni] })
      qc.invalidateQueries({ queryKey: ['credit-evaluations'] })
    },
  )

  const reset = () => { setRead(null); setPdf(null); setNote(''); setPlan(null); setPriority(true); setSubtract(true) }
  const goDni = (v: string) => { setDniInput(v); setSp(v ? { dni: v } : {}, { replace: true }) }
  const search = (e: FormEvent) => {
    e.preventDefault()
    const v = dniInput.replace(/\D/g, '')
    if (v.length !== 8) return
    if (v !== dni) reset()
    goDni(v)
  }
  const toResult = () => {
    if (window.innerWidth < 1024) setTimeout(() => resultRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150)
  }
  const onBoleta = (b: Boleta, p: string | null) => {
    setRead(b); setPdf(p); setNote(''); setPlan(null)
    goDni(dni || (isDni(b.dni) ? b.dni : ''))
    toResult()
  }
  const openSaved = (id: number, of = dni) => { reset(); setDniInput(of); setSp({ dni: of, ev: String(id) }, { replace: true }); toResult() }
  const again = () => {
    if (!saved.data) return
    reset()
    setRead(saved.data.boleta); setPriority(saved.data.priority_mode); setSubtract(saved.data.subtract_ignored)
    setSp({ dni }, { replace: true })
  }

  const c = cust.data
  const foreign = !!result && !result.checks.dni_match && !!result.checks.boleta_dni
  const shown = viewing ? saved.data?.plan && { n: saved.data.plan.months, refi: saved.data.plan.refinance } : plan
  const contractUrl = `/creditos/contrato?${new URLSearchParams({ dni, ...(shown ? { cuotas: String(shown.n) } : {}), ...(shown?.refi ? { refinanciar: '1' } : {}) })}`
  const toContract = !!c?.customer && !!result && Number(result.capacity) > 0 && !foreign && canGo('/creditos/contrato')
  return (
    <>
      <PageHeader title="Evaluación crediticia"
        subtitle="Busca al socio por DNI, lee su boleta MINEDU con el QR y mira cuánta cuota puede pagar." />
      {save.showing && boleta && result && (
        <RegisterProgress done={save.done} what="evaluación" customer={c?.customer?.name ?? `${boleta.apellidos} ${boleta.nombres}`}
          details={[`Boleta ${boleta.periodo}`, STATUS_SHORT[result.status], `disponible ${money(result.available)}`]}
          saving="Guardando en el historial del socio" opening="Volviendo a la evaluación…" />
      )}

      <form data-tour="eval-dni" onSubmit={search} className="mb-4 flex flex-wrap items-end gap-2">
        <Field label="DNI del socio" className="w-48">
          <Input inputMode="numeric" maxLength={8} value={dniInput} autoFocus={!dni} placeholder="8 dígitos"
            onChange={(e) => setDniInput(e.target.value.replace(/\D/g, ''))} className="tabular-nums" />
        </Field>
        <Button type="submit" disabled={dniInput.length !== 8}><Search size={15} /> Buscar</Button>
        {(dni || boleta || viewing) && <Button type="button" variant="secondary" onClick={() => { reset(); goDni('') }}>Nueva evaluación</Button>}
      </form>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-4">
          <Section title="Socio y créditos vigentes">
            {!dni ? <p className="text-sm text-slate-500">Escribe el DNI, o lee primero la boleta y se busca solo.</p>
              : cust.isPending ? <p className="text-sm text-slate-500">Buscando…</p>
              : cust.error ? <ErrorBox error={cust.error} />
              : c && <CustomerPanel c={c} onOpen={openSaved} savedId={savedId} />}
          </Section>
          {/* Con una evaluación abierta no se lee otra boleta (tampoco con Ctrl+V): primero «Nueva evaluación» */}
          <div data-tour="eval-boleta">
            {viewing || boleta
              ? <p className="px-1 text-xs text-slate-500">Para leer otra boleta, pulsa «Nueva evaluación».</p>
              : <BoletaReader onRead={onBoleta} dni={dni} name={c?.customer?.name ?? ''} />}
          </div>
        </div>

        <div data-tour="eval-resultado" ref={resultRef} className="scroll-mt-4 space-y-4">
          {viewing && saved.error ? <ErrorBox error={saved.error} /> : !boleta ? (
            dni || viewing ? (
              <Section title="Resultado">
                <p className="text-sm text-slate-500">{viewing ? 'Abriendo la evaluación…' : 'Lee la boleta del socio para calcular su liquidez.'}</p>
              </Section>
            ) : <Recent onOpen={openSaved} />
          ) : (
            <>
              {viewing && saved.data && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                  <span className="min-w-0"><b>Guardada el {fmtDateTime(saved.data.add_time)}</b>{saved.data.add_by && ` por ${saved.data.add_by}`}.
                    <span className="block text-xs text-slate-500">Se ve como ese día, aunque sus créditos hayan cambiado.</span></span>
                  <Button type="button" variant="secondary" onClick={again}><RefreshCw size={15} /> Recalcular con datos de hoy</Button>
                </div>
              )}
              <ErrorBox error={preview.error} />
              {!result && !preview.error && isDni(dni) && <Section title="Resultado"><div className="h-28 animate-pulse rounded-lg bg-slate-100" /></Section>}
              {!isDni(dni) && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">La boleta no trae un DNI legible: escribe arriba el del socio para ver el resultado.</p>}
              {result && <ResultPanel r={result} priority={priority} subtract={subtract} manual={isManual(boleta)} locked={viewing}
                onPriority={setPriority} onSubtract={setSubtract} hasCredits={viewing ? Number(result.system_quota) > 0 : (c?.credits.length ?? 0) > 0}
                onUseBoletaDni={foreign && !viewing ? () => goDni(result.checks.boleta_dni) : undefined} />}
              {!viewing && result && c && !foreign && <Simulator key={dni} r={result} c={c} onPlan={setPlan} />}
              {result && !foreign && (
                <Section title={viewing ? 'Evaluación guardada' : 'Guardar evaluación'}>
                  <ErrorBox error={save.error} />
                  {viewing
                    ? <>
                        {saved.data?.plan && <p className="mb-1 text-sm">Crédito propuesto: <b>{money(saved.data.plan.total)}</b> en {saved.data.plan.months} cuotas de <b>{money(saved.data.plan.quota)}</b> · {saved.data.plan.fits ? 'aprobado' : 'no aprobado'}</p>}
                        <p className="text-sm text-slate-600">{saved.data?.note || 'Sin nota.'}</p>
                      </>
                    : <Field label="Nota (opcional)">
                        <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: pide ampliación de S/ 300" />
                      </Field>}
                  {!viewing && <p className="mt-2 text-xs text-slate-500">{plan ? <>Se guarda con el crédito propuesto, que sale en la hoja del socio: {plan.text}.</> : 'Sin crédito propuesto: escribe el monto en la simulación para que salga en la hoja del socio.'}</p>}
                  <div className="mt-3 flex flex-wrap justify-end gap-2 max-sm:[&>*]:w-full max-sm:[&_button]:w-full">
                    {viewing && <Link to={`/creditos/evaluacion/${savedId}/hoja?hoja=interna`}><Button type="button" variant="secondary"><Printer size={15} /> Hoja interna</Button></Link>}
                    {viewing && <Link to={`/creditos/evaluacion/${savedId}/hoja`}><Button type="button" variant="secondary"><Printer size={15} /> Hoja para el socio</Button></Link>}
                    {toContract && <Link to={contractUrl}><Button type="button" variant={viewing ? 'primary' : 'secondary'}><FileSignature size={15} /> Registrar contrato</Button></Link>}
                    {!viewing && <Button onClick={save.run}><Save size={15} /> Guardar evaluación</Button>}
                  </div>
                </Section>
              )}
              <BoletaPanel b={boleta} pdf={viewing ? null : pdf} />
            </>
          )}
        </div>
      </div>
    </>
  )
}

/** Últimas evaluaciones guardadas; quien no ve todas las tiendas, solo las suyas. */
function Recent({ onOpen }: { onOpen: (id: number, dni: string) => void }) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [removing, setRemoving] = useState<ListRow | null>(null)
  const q = useDebounced(text.trim())
  const rows = useQuery({
    queryKey: ['credit-evaluations', q],
    queryFn: () => api<{ data: ListRow[] }>('/credit-evaluations', { query: { q: q || undefined, limit: 20 } }).then((r) => r.data),
    placeholderData: (prev) => prev,
  })
  const remove = useMutation({
    mutationFn: (h: ListRow) => api(`/credit-evaluations/${h.id}`, { method: 'DELETE' }),
    onSuccess: (_, h) => { setRemoving(null); toast.success('Evaluación eliminada', h.customer_name || `DNI ${h.dni}`) },
    onSettled: () => { // también si falló: quizá otra persona ya la había eliminado
      qc.invalidateQueries({ queryKey: ['credit-evaluations'] })
      qc.invalidateQueries({ queryKey: ['credit-eval'] })
    },
  })
  return (
    <Section title="Últimas evaluaciones">
      <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Buscar por nombre o DNI" aria-label="Buscar evaluaciones" className="mb-2" />
      <ErrorBox error={rows.error} />
      {rows.isPending && <div className="h-24 animate-pulse rounded-lg bg-slate-100" />}
      {rows.data?.length === 0 && <p className="py-3 text-sm text-slate-500">{q ? 'Ninguna coincide con la búsqueda.' : 'Aún no hay evaluaciones guardadas. Escribe el DNI de un socio para hacer la primera.'}</p>}
      <ul className="divide-y divide-slate-100 text-sm">
        {rows.data?.map((h) => (
          <li key={h.id} className="flex items-center gap-1">
            <button type="button" onClick={() => onOpen(h.id, h.dni)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-500/10">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{h.customer_name || `DNI ${h.dni}`}</span>
                <span className="block truncate text-xs text-slate-500">DNI {h.dni} · {fmtDateTime(h.add_time)} · {h.add_by}</span>
              </span>
              <span className="shrink-0 text-right">
                <StatusChip status={h.status} />
                <span className="mt-0.5 block text-xs text-slate-500 tabular-nums">disp. {money(h.available)}</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-slate-400 max-sm:hidden" />
            </button>
            {h.can_delete && (
              <button type="button" title="Eliminar evaluación" aria-label={`Eliminar la evaluación de ${h.customer_name || h.dni}`} onClick={() => { remove.reset(); setRemoving(h) }}
                className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600 max-sm:p-2.5"><Trash2 size={16} /></button>
            )}
          </li>
        ))}
      </ul>
      {removing && (
        <Modal open title="¿Eliminar la evaluación?" onClose={() => !remove.isPending && setRemoving(null)}
          footer={<>
            <Button variant="secondary" disabled={remove.isPending} onClick={() => setRemoving(null)}>Cancelar</Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(removing)}><Trash2 size={15} /> {remove.isPending ? 'Eliminando…' : 'Sí, eliminar'}</Button>
          </>}>
          <ErrorBox error={remove.error} />
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <div className="flex items-start justify-between gap-2"><b className="min-w-0">{removing.customer_name || `DNI ${removing.dni}`}</b><StatusChip status={removing.status} /></div>
            <div className="text-xs text-slate-500">DNI {removing.dni} · {removing.period ? `boleta de ${removing.period.toLowerCase()}` : 'boleta sin periodo'}</div>
            <div className="text-xs text-slate-500">Guardada el {fmtDateTime(removing.add_time)}{removing.add_by && ` por ${removing.add_by}`}</div>
          </div>
          <p className="mt-3 text-sm text-slate-600">Se borra con su boleta y su nota, y ya no podrás imprimir sus hojas. No se puede recuperar. Los créditos del socio no cambian.</p>
        </Modal>
      )}
    </Section>
  )
}

function StatusChip({ status }: { status: Status }) {
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium ${STATUS[status].cls}`}>{STATUS_SHORT[status]}</span>
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2>{action}</div>
      {children}
    </section>
  )
}

const CONDITION: Record<string, string> = { A: 'Activo', C: 'Cesante' }
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function CustomerPanel({ c, onOpen, savedId }: { c: CustomerEval; onOpen: (id: number) => void; savedId: number }) {
  const canGo = useCanGo()
  const p = c.customer, rec = c.record
  const late = c.credits.reduce((t, x) => t + Number(x.progress?.overdue_amount ?? 0), 0)
  const loanMonthly = c.loans.reduce((t, x) => t + Number(x.monthly), 0)
  return (
    <div className="space-y-4 text-sm">
      {p ? (
        <div>
          <div className="font-semibold">{p.name}</div>
          <div className="text-xs text-slate-500">DNI {c.dni}{p.age != null && ` · ${p.age} años`}{p.condition && CONDITION[p.condition] && ` · ${CONDITION[p.condition]}`}</div>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            <Info label="Convenio" value={p.agreement} />
            <Info label="Cargo" value={p.appointment} />
            <Info label="Centro de trabajo" value={p.workcenter} sub={p.workcenter_place} wide />
            <Info label="Teléfono" value={p.phones.join(' · ')} />
            <Info label="Código modular" value={p.modular_code} />
            <Info label="Dirección" value={p.address} sub={p.place} wide />
            <Info label="Correo" value={p.email} wide />
            {(Number(p.income) > 0 || Number(p.credit_limit) > 0) && (
              <Info label="Según el padrón" value={`Ingresos ${money(p.income)} · neto ${money(p.net_income)} · liquidez ${money(p.credit_limit)}`} wide />
            )}
          </dl>
        </div>
      ) : <p className="text-slate-600">No está registrado como socio: no tiene créditos con la cooperativa.</p>}

      {rec && rec.total > 0 && (
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-500/10">
          <div><b className="text-slate-800">{plural(rec.total, 'contrato')}</b>{rec.since && ` desde ${rec.since.slice(0, 4)}`}: {[
            rec.open && plural(rec.open, 'vigente'), rec.paid && plural(rec.paid, 'pagado'), rec.refinanced && plural(rec.refinanced, 'refinanciado'),
          ].filter(Boolean).join(', ')}.</div>
          <div>{rec.last_payment_date ? <>Último pago: {money(rec.last_payment_amount)} el {fmtDate(rec.last_payment_date)}.</> : 'Todavía no registra pagos.'}</div>
        </div>
      )}

      {c.credits.length > 0 ? (
        <div>
          <SubTitle>Créditos vigentes</SubTitle>
          <div className="grid grid-cols-3 gap-2 max-sm:gap-1.5">
            <Stat label="Paga al mes" value={money(c.system_quota)} />
            <Stat label="Debe" value={money(c.total_debt)} />
            <Stat label="Vencido" value={late > 0 ? money(late) : 'Nada'} bad={late > 0} />
          </div>
          <ul className="mt-2 space-y-2">
            {c.credits.map((x) => <CreditCard key={x.id} x={x} link={canGo('/creditos')} />)}
          </ul>
        </div>
      ) : p && <p className="text-slate-600">Sin créditos con saldo.</p>}

      {c.loans.length > 0 && (
        <div>
          <SubTitle>Préstamos personales</SubTitle>
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
            {c.loans.map((x) => (
              <li key={x.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  {canGo('/prestamos') ? <Link to={`/prestamos?ver=${x.id}`} target="_blank" className="font-medium text-brand-700 hover:underline">PP {x.code ?? x.id}</Link> : <span className="font-medium">PP {x.code ?? x.id}</span>}
                  <span className="block text-slate-500">Cuota {money(x.monthly)}</span>
                  {x.overdue > 0 ? <span className="block text-rose-700 dark:text-rose-300">{plural(x.overdue, 'cuota vencida', 'cuotas vencidas')}{x.next_due && ` desde el ${fmtDate(x.next_due)}`}</span>
                    : x.next_due && <span className="block text-slate-500">Próxima cuota: {fmtDate(x.next_due)}</span>}
                </span>
                <span className="shrink-0 text-right font-medium tabular-nums">{money(x.debt)}<span className="block font-normal text-slate-500">saldo</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-slate-500">{loanMonthly > 0 && <>Suman {money(loanMonthly)} al mes. </>}El resultado no los resta aparte: solo cuentan si ya salen como descuento en la boleta.</p>
        </div>
      )}

      {c.history.length > 0 && (
        <div>
          <SubTitle>Evaluaciones anteriores</SubTitle>
          <ul className="divide-y divide-slate-100 text-xs">
            {c.history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => onOpen(h.id)}
                  className={`flex w-full items-center justify-between gap-2 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-500/10 ${savedId === h.id ? 'font-semibold' : ''}`}>
                  <span><span className="capitalize">{h.period.toLowerCase() || 'boleta'}</span> <StatusChip status={h.status} />
                    <span className="block text-slate-500">{fmtDateTime(h.add_time)} · {h.add_by}</span></span>
                  <span className="text-right tabular-nums">{money(h.available)}<span className="block text-slate-500">disponible</span></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

const SubTitle = ({ children }: { children: ReactNode }) => <div className="mb-1.5 text-xs font-semibold text-slate-500 uppercase">{children}</div>

function Info({ label, value, sub, wide }: { label: string; value: string | null; sub?: string | null; wide?: boolean }) {
  if (!value && !sub) return null
  return (
    <div className={`min-w-0 ${wide ? 'col-span-2' : ''}`}>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium break-words">{value || '—'}{sub && <span className="block font-normal text-slate-500">{sub}</span>}</dd>
    </div>
  )
}

function Stat({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 max-sm:px-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`font-semibold tabular-nums max-sm:text-xs ${bad ? 'text-rose-700 dark:text-rose-300' : ''}`}>{value}</div>
    </div>
  )
}

/** Un contrato vigente: cuota y saldo, cuánto lleva pagado y si está atrasado. */
function CreditCard({ x, link }: { x: OpenCredit; link: boolean }) {
  const p = x.progress
  const financed = Number(p?.financed ?? 0)
  const done = financed > 0 ? Math.min(100, Math.max(0, Math.round((1 - Number(x.debt) / financed) * 100))) : 0
  const late = (p?.overdue_count ?? 0) > 0
  return (
    <li className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          {link ? <Link to={`/creditos?ver=${x.id}`} target="_blank" className="text-sm font-medium text-brand-700 hover:underline">{x.contract}</Link> : <span className="text-sm font-medium">{x.contract}</span>}
          <span className="block text-slate-500">{[x.agreement, fmtDate(x.date), p?.store].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="shrink-0 text-right tabular-nums"><b className="text-sm">{money(x.debt)}</b><span className="block text-slate-500">saldo</span></span>
      </div>
      {p && (
        <>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`Avance: ${done} %`}>
            <div className="h-full rounded-full bg-brand-600" style={{ width: `${done}%` }} />
          </div>
          <div className="mt-1 flex justify-between gap-2 text-slate-500"><span>Avance {done} % de {money(financed)}</span><span>{plural(p.pending, 'cuota')} por pagar</span></div>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
            <Info label="Cuota mensual" value={money(x.installment_amount)} sub={`pactado a ${plural(p.installments, 'cuota')}`} />
            <Info label="Último pago" value={p.last_payment_date ? money(p.last_payment_amount) : 'Ninguno'} sub={p.last_payment_date && fmtDate(p.last_payment_date)} />
            {!late && <Info label="Próxima cuota" value={x.next_installment_date && fmtDate(x.next_installment_date)} />}
            <Info label="Última cuota" value={p.last_installment_date && fmtDate(p.last_installment_date)} />
            <Info label="Forma de pago" value={p.paymentmethod} />
            <Info label="Vendedor" value={p.salesman} />
          </dl>
          {late && <p className="mt-2 rounded-md bg-rose-50 px-2 py-1 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{plural(p.overdue_count, 'cuota vencida', 'cuotas vencidas')} por {money(p.overdue_amount)}{p.overdue_since && `, desde el ${fmtDate(p.overdue_since)}`}</p>}
          {p.carried > 0 && <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-amber-800 dark:bg-amber-500/10 dark:text-amber-800">{p.carried === 1 ? 'Una vez' : `${p.carried} veces`} no se cobró la cuota completa y el resto pasó a una cuota adicional</p>}
        </>
      )}
    </li>
  )
}

// ---------------------------------------------------------------- lectura de la boleta

function BoletaReader({ onRead, dni, name }: { onRead: (b: Boleta, pdf: string | null) => void; dni: string; name: string }) {
  const [manual, setManual] = useState(false)
  const [scan, setScan] = useState(false)
  const [session, setSession] = useState<{ id: string; captcha: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const canScan = cameraAvailable()

  const start = useMutation({
    mutationFn: (u: string) => api<{ data: { session_id: string; captcha: string } }>('/credit-eval/boleta/start', { method: 'POST', body: { url: u } }),
    onSuccess: (r) => setSession({ id: r.data.session_id, captcha: r.data.captcha }),
  })
  const go = (u: string) => {
    if (!/^https?:\/\//i.test(u.trim())) { setMsg('El QR no tiene el enlace de una boleta MINEDU.'); return }
    setMsg(null); start.mutate(u.trim())
  }

  const fromFile = async (f: Blob) => {
    setMsg(null)
    if (!isPdf(f) && !f.type.startsWith('image/')) { setMsg('Usa una imagen (JPG, PNG) o el PDF de la boleta.'); return }
    setBusy(isPdf(f) ? 'Buscando el QR en el PDF…' : 'Buscando el QR en la imagen…')
    try {
      const v = await readQr(f)
      if (v) go(v)
      else setMsg(isPdf(f) ? 'No se encontró un QR en el PDF.' : 'No se encontró un QR en la imagen. Prueba con una imagen más grande o nítida.')
    } catch {
      setMsg('No se pudo abrir el archivo.')
    } finally {
      setBusy(null)
    }
  }

  // Ctrl+V con una imagen copiada, desde cualquier parte de la pantalla (no dentro de otros campos)
  const fromFileRef = useRef(fromFile)
  fromFileRef.current = fromFile
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el?.closest('input, textarea, [contenteditable="true"]') || modalIsOpen()) return
      const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith('image/') || isPdf(x))
      if (f) { e.preventDefault(); void fromFileRef.current(f) }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  const working = !!busy || start.isPending
  return (
    <Section title="Boleta de pago (QR)">
      <ErrorBox error={start.error} />
      {msg && <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{msg}</p>}
      <div tabIndex={0} role="button" aria-label="Pega o arrastra la imagen del QR o el PDF de la boleta"
        onClick={() => !working && fileRef.current?.click()}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !working) { e.preventDefault(); fileRef.current?.click() } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f && !working) void fromFile(f) }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm outline-none transition
          focus-visible:border-brand-500 ${over ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-slate-300 hover:border-slate-400'}`}>
        {working ? (
          <><RefreshCw size={22} className="animate-spin text-slate-400" /><span className="text-slate-600">{busy ?? 'Abriendo la boleta…'}</span></>
        ) : (
          <>
            <QrCode size={26} className="text-slate-400" />
            <span><b>Pega la imagen del QR</b> (Ctrl+V) o arrastra aquí una imagen o el PDF de la boleta</span>
            <span className="text-xs text-slate-500">o toca para elegir el archivo</span>
          </>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void fromFile(f) }} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={working} onClick={() => fileRef.current?.click()}><FileUp size={15} /> Subir imagen o PDF</Button>
        {canScan && <Button type="button" disabled={working} onClick={() => setScan(true)}><Camera size={15} /> Abrir cámara</Button>}
        <Button type="button" variant="ghost" disabled={working} onClick={() => setManual(true)}><PencilLine size={15} /> Escribir a mano</Button>
      </div>
      {start.error && <p className="mt-2 text-xs text-slate-500">Si el servidor del MINEDU no responde, puedes copiar los montos con «Escribir a mano».</p>}
      {manual && <ManualBoleta dni={dni} name={name} onClose={() => setManual(false)} onDone={(b) => { setManual(false); onRead(b, null) }} />}
      {scan && <QrScanner onClose={() => setScan(false)} onCode={(v) => { setScan(false); go(v) }} />}
      {session && <CaptchaDialog session={session} onClose={() => setSession(null)}
        onRead={(b, p) => { setSession(null); onRead(b, p); toast.success('Boleta leída', `${b.periodo} · ${b.apellidos} ${b.nombres}`) }} />}
    </Section>
  )
}

const MONTHS = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE']
const COMMON = ['AFP', 'ONP D.L. 19990', 'DERRAMA MAGISTERIAL', 'RENTA DE QUINTA', 'JUDICIAL', 'BANCO', 'CAJA', 'FINANCIERA']
type ManualRow = { key: number; concepto: string; monto: string }

/** Boleta escrita a mano, para cuando el lector del MINEDU no responde. El orden de los descuentos importa para el cálculo. */
function ManualBoleta({ dni, name, onClose, onDone }: { dni: string; name: string; onClose: () => void; onDone: (b: Boleta) => void }) {
  const [periods] = useState(() => Array.from({ length: 6 }, (_, k) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k)
    return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
  }))
  const nextKey = useRef(10)
  const row = (concepto = ''): ManualRow => ({ key: nextKey.current++, concepto, monto: '' })
  const [id, setId] = useState(dni)
  const [period, setPeriod] = useState(periods[1])
  const [inc, setInc] = useState<ManualRow[]>([{ key: 1, concepto: 'REMUNERACIÓN', monto: '' }])
  const [dis, setDis] = useState<ManualRow[]>([{ key: 2, concepto: '', monto: '' }])
  const clean = (rows: ManualRow[]) => rows.filter((x) => Number(x.monto) > 0).map((x) => ({ concepto: x.concepto.trim() || 'SIN NOMBRE', monto: Number(x.monto).toFixed(2) }))
  const sum = (rows: ManualRow[]) => rows.reduce((s, x) => s + (Number(x.monto) || 0), 0)
  const unnamed = [...inc, ...dis].some((x) => Number(x.monto) > 0 && !x.concepto.trim())
  const ready = isDni(id) && sum(inc) > 0 && !unnamed && sum(dis) <= sum(inc)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    onDone({
      origen: 'manual', periodo: period, dni: id, apellidos: '', nombres: id === dni ? name : '', ugel: '', region: '', cargo: '', centro_trabajo: '',
      tipo_servidor: '', regimen_ley: '', situacion: '', entidad_bancaria: '', ingresos: clean(inc), descuentos: clean(dis),
      total_ingresos: sum(inc).toFixed(2), total_descuentos: sum(dis).toFixed(2), neto_pagar: (sum(inc) - sum(dis)).toFixed(2),
    })
  }
  const block = (title: string, what: string, rows: ManualRow[], set: (f: (r: ManualRow[]) => ManualRow[]) => void, extra?: ReactNode) => (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs font-semibold text-slate-500 uppercase">{title}</legend>
      <div className="space-y-1.5">
        {rows.map((x, i) => (
          <div key={x.key} className="flex items-center gap-1.5">
            <Input value={x.concepto} maxLength={80} list={what === 'descuento' ? 'boleta-conceptos' : undefined} placeholder="Concepto" aria-label={`Concepto del ${what} ${i + 1}`}
              onChange={(e) => set((rs) => rs.map((o) => (o.key === x.key ? { ...o, concepto: e.target.value.toUpperCase() } : o)))} />
            <Input type="number" inputMode="decimal" min="0" step="0.01" value={x.monto} placeholder="0.00" aria-label={`Monto del ${what} ${i + 1}`} className="!w-28 shrink-0 text-right tabular-nums"
              onChange={(e) => set((rs) => rs.map((o) => (o.key === x.key ? { ...o, monto: e.target.value } : o)))} />
            <button type="button" title="Quitar" aria-label={`Quitar ${what} ${i + 1}`} disabled={rows.length === 1} onClick={() => set((rs) => rs.filter((o) => o.key !== x.key))}
              className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 disabled:opacity-30"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <Button type="button" variant="ghost" className="!h-8 !px-2 !text-xs" onClick={() => set((rs) => [...rs, row()])}><Plus size={14} /> Agregar</Button>
        {extra}
        <span className="ml-auto text-sm font-semibold tabular-nums">{money(sum(rows))}</span>
      </div>
    </fieldset>
  )
  return (
    <Modal open wide title="Escribir la boleta a mano" onClose={onClose}
      footer={<><span className="mr-auto self-center text-sm">Neto: <b className="tabular-nums">{money(sum(inc) - sum(dis))}</b></span>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" form="manual-boleta" disabled={!ready}>Calcular</Button></>}>
      <form id="manual-boleta" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-[2fr_3fr] gap-3">
          <Field label="DNI de la boleta"><Input inputMode="numeric" maxLength={8} value={id} autoFocus={!dni} onChange={(e) => setId(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Mes de la boleta"><Select value={period} onChange={(e) => setPeriod(e.target.value)}>{periods.map((p) => <option key={p}>{p}</option>)}</Select></Field>
        </div>
        {block('Ingresos', 'ingreso', inc, setInc)}
        {block('Descuentos', 'descuento', dis, setDis, !dis.some((x) => /MULTIPLES\s?CB|COOPMULT/.test(x.concepto))
          && <Button type="button" variant="ghost" className="!h-8 !px-2 !text-xs" onClick={() => setDis((rs) => [...rs.filter((x) => x.concepto || x.monto), row('MULTIPLESCB')])}><Plus size={14} /> Descuento de la cooperativa</Button>)}
        <datalist id="boleta-conceptos">{COMMON.map((x) => <option key={x} value={x} />)}</datalist>
        <p className="text-xs text-slate-500">Copia los conceptos como salen en la boleta y los descuentos <b>en el mismo orden</b>: los que van antes del de la cooperativa tienen prioridad.</p>
        {unnamed && <p className="text-xs text-amber-700 dark:text-amber-300">Falta el concepto en alguna fila con monto.</p>}
        {sum(inc) > 0 && sum(dis) > sum(inc) && <p className="text-xs text-rose-700 dark:text-rose-300">Los descuentos superan a los ingresos: revisa los montos.</p>}
      </form>
    </Modal>
  )
}

function QrScanner({ onClose, onCode }: { onClose: () => void; onCode: (v: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState<string | null>(null)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [cams, setCams] = useState(0)
  const onCodeRef = useRef(onCode)
  onCodeRef.current = onCode
  useEffect(() => {
    let stream: MediaStream | null = null
    let timer = 0
    let alive = true
    setErr(null)
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false })
      .then(async (s) => {
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return }
        stream = s
        const devs = await navigator.mediaDevices.enumerateDevices().catch(() => [])
        setCams(devs.filter((d) => d.kind === 'videoinput').length)
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}) }
        const tick = async () => {
          if (!alive || !video.current) return
          try {
            if (video.current.readyState >= 2) {
              const v = await readQrFrame(video.current)
              if (v && alive) { onCodeRef.current(v); return }
            }
          } catch { /* sigue intentando */ }
          timer = window.setTimeout(tick, 250)
        }
        void tick()
      })
      .catch((e: DOMException) => setErr(
        e?.name === 'NotAllowedError' ? 'No diste permiso para usar la cámara. Actívalo en el candado de la barra de direcciones y vuelve a intentar.'
          : e?.name === 'NotFoundError' ? 'No se encontró una cámara en este equipo.'
            : 'No se pudo abrir la cámara. Puede que otra aplicación la esté usando.'))
    return () => { alive = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [facing])
  return (
    <Modal open title="Escanear QR de la boleta" onClose={onClose}
      footer={<>
        {cams > 1 && !err && <Button variant="secondary" className="mr-auto" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}><RefreshCw size={15} /> Cambiar cámara</Button>}
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
      </>}>
      {err ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">{err}</p> : (
        <div className="relative overflow-hidden rounded-lg bg-black">
          <video ref={video} playsInline muted className={`aspect-square w-full object-cover ${facing === 'user' ? '-scale-x-100' : ''}`} />
          <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-xl border-2 border-white/80" />
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">Acerca el QR de la boleta (en papel o en otra pantalla) al recuadro; se lee solo.</p>
    </Modal>
  )
}

function CaptchaDialog({ session, onClose, onRead }: { session: { id: string; captcha: string }; onClose: () => void; onRead: (b: Boleta, pdf: string | null) => void }) {
  const [img, setImg] = useState(session.captcha)
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const reload = useMutation({
    mutationFn: () => api<{ data: { captcha: string } }>('/credit-eval/boleta/captcha', { method: 'POST', body: { session_id: session.id } }),
    onSuccess: (r) => { setImg(r.data.captcha); setText('') },
  })
  const validate = useMutation({
    mutationFn: () => api<{ data: { ok: boolean; datos?: Boleta; pdf?: string | null; error?: string; captcha?: string | null } }>('/credit-eval/boleta/validate', { method: 'POST', body: { session_id: session.id, captcha: text } }),
    onSuccess: (r) => {
      if (r.data.ok && r.data.datos) return onRead(r.data.datos, r.data.pdf ?? null)
      setMsg(r.data.error ?? 'No se pudo leer la boleta.')
      if (r.data.captcha) setImg(r.data.captcha)
      setText('')
    },
  })
  const src = img.startsWith('data:') ? img : `data:image/gif;base64,${img}`
  return (
    <Modal open title="Código de verificación del MINEDU" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button type="submit" form="captcha-form" disabled={!text.trim() || validate.isPending}>{validate.isPending ? 'Leyendo boleta…' : 'Leer boleta'}</Button></>}>
      <form id="captcha-form" onSubmit={(e) => { e.preventDefault(); setMsg(null); validate.mutate() }}>
        <ErrorBox error={validate.error ?? reload.error} />
        {msg && <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{msg}</p>}
        <p className="mb-3 text-sm text-slate-600">Escribe el código que muestra la imagen; va todo en mayúsculas (se pone solo).</p>
        <div className="mb-3 flex items-center gap-2">
          <img src={src} alt="Código de verificación" className="h-16 rounded border border-slate-200 bg-white" />
          <button type="button" onClick={() => reload.mutate()} disabled={reload.isPending} title="Otra imagen"
            className="rounded p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"><RefreshCw size={17} className={reload.isPending ? 'animate-spin' : ''} /></button>
        </div>
        <Field label="Código"><Input value={text} autoFocus maxLength={16} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setText(e.target.value.toUpperCase().replace(/\s/g, ''))} className="text-lg tracking-widest uppercase" /></Field>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------- resultado y boleta

function Row({ label, value, strong, minus, hint }: { label: ReactNode; value: string | null | undefined; strong?: boolean; minus?: boolean; hint?: ReactNode }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${strong ? 'border-t border-slate-200 font-semibold' : ''}`}>
      <span>{label}{hint && <span className="block text-[0.6875rem] font-normal text-slate-500">{hint}</span>}</span>
      <span className="tabular-nums whitespace-nowrap">{minus && Number(value) ? '− ' : ''}{money(value)}</span>
    </div>
  )
}
const names = (ls: Line[]) => ls.length ? ls.map((l) => `${l.concepto} ${money(l.monto)}`).join(' · ') : undefined

function ResultPanel({ r, priority, subtract, onPriority, onSubtract, hasCredits, manual, locked, onUseBoletaDni }: {
  r: Result; priority: boolean; subtract: boolean; onPriority: (v: boolean) => void; onSubtract: (v: boolean) => void; hasCredits: boolean
  manual: boolean; locked: boolean; onUseBoletaDni?: () => void
}) {
  const foreign = !r.checks.dni_match && !!r.checks.boleta_dni
  const st = STATUS[r.status]
  const diff = Number(r.checks.quota_diff)
  const warnings = [
    !r.checks.dni_match && !foreign && 'La boleta no trae un DNI legible: comprueba que sea del socio.',
    manual && 'Montos escritos a mano: compáralos con la boleta original.',
    r.checks.old && `La boleta ${locked ? 'tenía' : 'tiene'} ${r.checks.age_months} meses de antigüedad${locked ? '' : ': pide una más reciente'}.`,
    r.checks.situacion && !/ACTIV/i.test(r.checks.situacion) && `Situación en la boleta: ${r.checks.situacion}.`,
    hasCredits && Math.abs(diff) >= 1 && `El descuento CB de la boleta (${money(r.cb_discount)}) ${diff > 0 ? 'supera' : 'es menor que'} la cuota registrada aquí (${money(r.system_quota)}) por ${money(Math.abs(diff))}.`,
  ].filter(Boolean) as string[]
  if (foreign) {
    return (
      <Section title="Resultado">
        <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${STATUS.SIN_LIQUIDEZ.cls}`}>
          <XCircle size={22} className="shrink-0" />
          <div className="min-w-0 text-sm">
            <div className="text-base font-bold">La boleta es de otra persona</div>
            Su DNI es <b>{r.checks.boleta_dni}</b>, no el del socio buscado. No sirve para evaluarlo ni se puede guardar.
            {onUseBoletaDni && <div className="mt-2"><Button type="button" variant="secondary" onClick={onUseBoletaDni}>Evaluar al DNI {r.checks.boleta_dni}</Button></div>}
          </div>
        </div>
      </Section>
    )
  }
  const cap = Math.max(0, Number(r.capacity))
  const used = cap > 0 ? Math.min(100, (Number(r.committed) / cap) * 100) : 100
  const free = Number(r.available)
  return (
    <Section title="Resultado">
      <div className={`mb-3 flex items-start gap-3 rounded-xl border px-4 py-3 ${st.cls}`}>
        {st.icon}
        <div className="min-w-0">
          <div className="font-bold">{st.label}</div>
          <div className="text-sm">
            {r.status === 'APROBADO' && <>Puede pagar hasta <b>{money(r.available)}</b> más de cuota mensual{Number(r.committed) > 0 ? ' (ampliación)' : ''}.</>}
            {r.status === 'REDUCIR' && free === 0 && <>Ya paga justo lo máximo que soporta (<b>{money(r.capacity)}</b>): no puede tomar más cuota.</>}
            {r.status === 'REDUCIR' && free < 0 && <>Su cuota con la cooperativa ({money(r.committed)}) supera lo que soporta: la cuota total no debe pasar de <b>{money(r.capacity)}</b>.</>}
            {r.status === 'SIN_LIQUIDEZ' && <>Sus descuentos ya ocupan todo el margen: no soporta cuota con la cooperativa.</>}
          </div>
        </div>
      </div>
      <div className="mb-3 rounded-xl border border-slate-200 p-3">
        <dl className="grid grid-cols-3 gap-2 text-center">
          {([['Cuota máxima', r.capacity], ['Ya paga', r.committed], [free < 0 ? 'Se pasa por' : 'Disponible', Math.abs(free)]] as const).map(([k, v], i) => (
            <div key={k} className="min-w-0">
              <dt className="text-[0.6875rem] text-slate-500">{k}</dt>
              <dd className={`text-sm font-bold whitespace-nowrap tabular-nums sm:text-lg ${i < 2 ? '' : free > 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>{money(v)}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-emerald-200 dark:bg-emerald-500/30" role="img" aria-label={`Usa el ${Math.round(used)} % de su cuota máxima`}>
          <div className={`h-full ${free < 0 ? 'bg-rose-500' : 'bg-slate-500'}`} style={{ width: `${used}%` }} />
        </div>
      </div>
      {warnings.length > 0 && (
        <ul className="mb-3 space-y-1 text-sm text-amber-800 dark:text-amber-300">
          {warnings.map((w) => <li key={w} className="flex gap-1.5"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{w}</li>)}
        </ul>
      )}

      <details className="group text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 py-1 font-medium text-brand-700 select-none dark:text-brand-300 [&::-webkit-details-marker]:hidden">
          <ChevronRight size={16} className="transition-transform group-open:rotate-90" /> Cómo se calculó
        </summary>
        <div className="mt-1">
        <Row label="Total de ingresos" value={r.total_income} />
        {priority && <Row label="Ingresos no permanentes" value={r.excluded_income} minus hint={names(r.lines.excluded)} />}
        <Row label="Ingresos válidos" value={r.valid_income} strong />
        {priority ? <>
          <Row label="Descuentos de ley" value={r.legal_discounts} minus hint={names(r.lines.legal)} />
          <Row label="Neto tras descuentos de ley" value={r.net_after_legal} strong />
          <Row label="Capacidad (50 %)" value={r.base_capacity} />
          <Row label="Descuentos antes del CB (tienen prioridad)" value={r.prior_discounts} minus hint={names(r.lines.prior)} />
          {Number(r.ignored_discounts) > 0 && (
            <Row label={subtract ? 'Descuentos después del CB (se restan)' : 'Descuentos después del CB (no se cuentan)'}
              value={subtract ? r.ignored_discounts : '0'} minus={subtract} hint={names(r.lines.ignored)} />
          )}
        </> : <>
          <Row label="Capacidad (50 %)" value={r.base_capacity} />
          <Row label="Descuentos (sin el de la cooperativa)" value={r.legal_discounts} minus />
        </>}
        <Row label="Cuota máxima para la cooperativa" value={r.capacity} strong />
        {r.committed_source === 'sistema'
          ? <Row label="Cuota con la cooperativa (registrada aquí)" value={r.committed} minus hint={`Mayor que el descuento CB de la boleta (${money(r.cb_discount)}): incluye contratos que aún no figuran en ella`} />
          : <Row label="Descuento CB actual en la boleta" value={r.cb_discount} minus hint={names(r.lines.cb)} />}
        <Row label="Disponible para nueva cuota" value={r.available} strong />
        </div>
      <fieldset disabled={locked} className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 disabled:opacity-60">
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={priority} onChange={(e) => onPriority(e.target.checked)} />
          Modo prioridad (descuenta lo no permanente y respeta el orden de los descuentos)</label>
        {priority && <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={subtract} onChange={(e) => onSubtract(e.target.checked)} />
          Restar también los descuentos que figuran después del de la cooperativa</label>}
      </fieldset>
      </details>
    </Section>
  )
}

// ---------------------------------------------------------------- simulación de un nuevo crédito

export interface Plan { amount: number; n: number; refi: boolean; text: string }

const MAX_CUOTAS = 120 // el mismo tope que al registrar el contrato
// Plazo corto: hasta 6 cuotas, los productos cuestan 25% menos. El saldo que se refinancia no se rebaja.
const SHORT_TERM = 6
const SHORT_TERM_OFF = 0.25
const priceRate = (k: number) => (k <= SHORT_TERM ? 1 - SHORT_TERM_OFF : 1)
const OFF_LABEL = `${SHORT_TERM_OFF * 100}%`
const ceilCent = (v: number) => Math.ceil(v * 100 - 1e-6) / 100

/**
 * Contrato nuevo, como se registran aquí: el monto se reparte en cuotas iguales, sin interés.
 * Con refinanciación, el saldo de sus créditos vigentes pasa al contrato nuevo y sus cuotas actuales se reemplazan:
 * el límite es la cuota máxima para la cooperativa. Sin refinanciar, el límite es lo disponible.
 * El monto de productos se escribe a precio normal; hasta SHORT_TERM cuotas se le resta la rebaja.
 */
function Simulator({ r, c, onPlan }: { r: Result; c: CustomerEval; onPlan: (p: Plan | null) => void }) {
  const debt = Number(c.total_debt)
  const [refi, setRefi] = useState(debt > 0)
  const [months, setMonths] = useState('12')
  const n = Number(months)
  const okN = n >= 1 && n <= MAX_CUOTAS
  const [amount, setAmount] = useState('')
  const budget = Math.max(0, Number(refi ? r.capacity : r.available))
  const carried = refi ? debt : 0
  const maxNew = (k: number) => Math.max(0, Math.floor(((budget * k - carried) / priceRate(k)) * 100 + 1e-6) / 100) // a precio normal
  const amt = Number(amount) || 0
  const netOf = (k: number) => Math.round(amt * priceRate(k) * 100) / 100
  const net = netOf(n)
  const off = okN ? Math.round((amt - net) * 100) / 100 : 0
  const total = okN ? net + carried : 0 // sin un número de cuotas válido no hay simulación
  const quota = total > 0 ? ceilCent(total / n) : 0
  const fitsIn = (k: number) => ceilCent((netOf(k) + carried) / k) <= budget + 0.004
  const fits = quota <= budget + 0.004
  // Con la rebaja, 6 cuotas pueden caber aunque 7 no: se buscan por separado el siguiente plazo y el plazo corto.
  const minN = total > 0 && !fits ? Array.from({ length: Math.max(0, 60 - n) }, (_, i) => n + 1 + i).find(fitsIn) : undefined
  const shortFits = total > 0 && !fits && amt > 0 && n > SHORT_TERM && fitsIn(SHORT_TERM)

  useEffect(() => {
    onPlan(total > 0
      ? { amount: Math.round(amt * 100) / 100, n, refi: carried > 0, text: `${amt ? money(net) : 'sin productos'}${off ? ` (${money(amt)} menos ${OFF_LABEL})` : ''}${carried ? ` + saldo refinanciado ${money(carried)}` : ''} en ${n} cuotas de ${money(quota)}${fits ? '' : ' (excede)'}` }
      : null)
  }, [amt, net, off, carried, n, quota, fits, total, onPlan])

  return (
    <Section title="Simulación de nuevo crédito">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Productos (S/)">
          <Input type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={okN ? `Hasta ${money(maxNew(n))}` : ''} className="tabular-nums" />
        </Field>
        <Field label="Cuotas" error={months && !okN ? `De 1 a ${MAX_CUOTAS}` : undefined}>
          <Input inputMode="numeric" maxLength={3} value={months} placeholder="12" className="tabular-nums"
            onChange={(e) => setMonths(e.target.value.replace(/\D/g, ''))} onFocus={(e) => e.target.select()} onBlur={() => { if (!n) setMonths('12') }} />
        </Field>
        <div className="flex items-end pb-1.5">
          {debt > 0 && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={refi} onChange={(e) => setRefi(e.target.checked)} />
              Refinanciar su saldo ({money(debt)})</label>
          )}
        </div>
      </div>

      <p className="mt-2 text-xs text-slate-500">
        {refi
          ? <>El saldo pasa al contrato nuevo y sus cuotas actuales ({money(c.system_quota)}) se reemplazan: la cuota nueva puede llegar a {money(budget)}.</>
          : <>Sus cuotas actuales siguen; la cuota nueva puede llegar a {money(budget)} (lo disponible).</>}
        {' '}Hasta {SHORT_TERM} cuotas, los productos tienen <b>{OFF_LABEL} menos</b>; escribe el precio normal.
      </p>

      {total > 0 && (
        <div className={`mt-3 rounded-xl border px-4 py-3 text-sm ${fits ? STATUS.APROBADO.cls : STATUS.SIN_LIQUIDEZ.cls}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span>Contrato de <b>{money(total)}</b>{carried > 0 && <> ({money(net)} + saldo {money(carried)})</>} en {n} cuotas</span>
            <span className="text-lg font-bold tabular-nums">{money(quota)} / mes</span>
          </div>
          {off > 0 && <div className="mt-1">Productos: {money(amt)} − {OFF_LABEL} ({money(off)}) = <b>{money(net)}</b>. Al registrar el contrato, usa el precio ya rebajado.</div>}
          <div className="mt-1">
            {fits
              ? <>Cabe en su liquidez: le quedan {money(budget - quota)} de margen.</>
              : <>Excede su liquidez por {money(quota - budget)}.{shortFits && <> Sí cabe en <b>{SHORT_TERM} cuotas</b>, con {OFF_LABEL} menos.</>}{minN ? <> {shortFits ? 'También puede ir a' : 'Necesita al menos'} <b>{minN} cuotas</b>{shortFits && ' o más'}, o bajar el monto a {money(maxNew(n))}.</> : <> Baja el monto a {money(maxNew(n))}.</>}</>}
          </div>
        </div>
      )}

      <table className="mt-3 w-full text-xs">
        <thead className="text-left text-[0.6875rem] text-slate-500 uppercase">
          <tr><th className="py-1">Plazo</th><th className="py-1 text-right">Máximo en productos</th>{refi && debt > 0 && <th className="py-1 text-right">Total del contrato</th>}</tr>
        </thead>
        <tbody>
          {[SHORT_TERM, 10, 12, 15, 18, 24].map((k) => (
            <tr key={k} className={`border-t border-slate-100 ${k === n ? 'font-semibold' : ''}`}>
              <td className="py-1.5"><button type="button" className="hover:underline" onClick={() => setMonths(String(k))}>{k} cuotas de hasta {money(budget)}</button>{k <= SHORT_TERM && <span className="ml-1.5 rounded bg-brand-50 px-1.5 py-0.5 text-[0.6875rem] font-medium whitespace-nowrap text-brand-700">−{OFF_LABEL}</span>}</td>
              <td className="py-1.5 text-right tabular-nums">{money(maxNew(k))}</td>
              {refi && debt > 0 && <td className="py-1.5 text-right tabular-nums">{money(Math.round(maxNew(k) * priceRate(k) * 100) / 100 + carried)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {budget <= 0 && <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">Sin margen: no soporta una cuota nueva{debt > 0 && !refi ? '; prueba refinanciando su saldo' : ''}.</p>}
    </Section>
  )
}

function BoletaPanel({ b, pdf }: { b: Boleta; pdf: string | null }) {
  const openPdf = () => {
    if (!pdf) return
    const bytes = Uint8Array.from(atob(pdf), (ch) => ch.charCodeAt(0))
    window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank', 'noopener')
  }
  const list = (title: string, items: Concept[], total: string) => (
    <div>
      <div className="mb-1 text-[0.6875rem] font-semibold text-slate-500 uppercase">{title}</div>
      {items.map((i, n) => (
        <div key={n} className={`flex justify-between gap-2 py-0.5 ${/MULTIPLES\s?CB|COOPMULT/i.test(i.concepto) ? 'font-semibold text-brand-700 dark:text-brand-300' : ''}`}>
          <span className="min-w-0 truncate" title={i.concepto}>{i.concepto}</span><span className="tabular-nums">{money(i.monto)}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 font-semibold"><span>Total</span><span className="tabular-nums">{money(total)}</span></div>
    </div>
  )
  return (
    <Section title={`Boleta · ${b.periodo || 'sin periodo'}${isManual(b) ? ' (escrita a mano)' : ''}`}
      action={pdf && <Button variant="secondary" className="!h-8 !px-2.5 !text-xs" onClick={openPdf}><FileText size={14} /> Ver PDF</Button>}>
      <div className="mb-3 text-sm">
        <div className="font-semibold">{`${b.apellidos} ${b.nombres}`.trim()} <span className="font-normal text-slate-500">{(b.apellidos || b.nombres) && '· '}DNI {b.dni || '—'}</span></div>
        <div className="text-xs text-slate-500">{[b.ugel, b.centro_trabajo, b.cargo, b.tipo_servidor, b.regimen_ley, b.situacion].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
        {list('Ingresos', b.ingresos, b.total_ingresos)}
        {list('Descuentos', b.descuentos, b.total_descuentos)}
      </div>
      <div className="mt-2 text-right text-sm">Neto a pagar: <b className="tabular-nums">{money(b.neto_pagar)}</b></div>
    </Section>
  )
}
