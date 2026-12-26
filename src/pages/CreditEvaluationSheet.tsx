import { AlertTriangle, ArrowLeft, Printer } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import PrintFrame from '../components/PrintFrame'
import Watermark from '../components/Watermark'
import { ErrorBox } from '../components/ui'
import { COMPANY } from '../lib/company'
import { fmtDateTime, money } from '../lib/format'
import { isManual, STATUS_SHORT, useSavedEval, type Line, type SavedEval, type SavedPlan, type Status } from './CreditEvaluation'
import { useLightTheme } from './CreditReport'

/**
 * Evaluación crediticia guardada, en dos hojas:
 * - para el socio (la que se abre por defecto): si está aprobado y el detalle del crédito propuesto (saldo refinanciado, productos,
 *   cuota y plazo), sin el cálculo ni la nota del asesor;
 * - interna (?hoja=interna): el cálculo explicado paso a paso, para el personal y el expediente.
 */
export default function CreditEvaluationSheet() {
  useLightTheme()
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const q = useSavedEval(id)
  const e = q.data
  const [sp, setSp] = useSearchParams()
  const internal = sp.get('hoja') === 'interna'

  useEffect(() => {
    if (!e) return
    const prev = document.title
    document.title = `evaluacion-${e.dni}-${e.id}${internal ? '-interna' : ''}` // nombre sugerido al guardar como PDF
    return () => { document.title = prev }
  }, [e, internal])

  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 print:bg-white">
      <div className="no-print sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2 px-4 py-2.5">
          <button type="button" onClick={() => navigate(e ? `/creditos/evaluacion?dni=${e.dni}&ev=${e.id}` : '/creditos/evaluacion')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowLeft size={16} /> Volver
          </button>
          <div className="flex rounded-lg border border-slate-200 p-0.5 text-sm max-sm:order-last max-sm:w-full" role="radiogroup" aria-label="Hoja">
            {([[false, 'Para el socio'], [true, 'Interna, con cálculo']] as const).map(([k, label]) => (
              <button key={label} type="button" role="radio" aria-checked={internal === k} onClick={() => setSp(k ? { hoja: 'interna' } : {}, { replace: true })}
                className={`h-8 rounded-md px-3 max-sm:flex-1 ${internal === k ? 'bg-brand-600 font-medium text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>
            ))}
          </div>
          <button type="button" onClick={() => window.print()} disabled={!e}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
            <Printer size={16} /> <span className="sm:hidden">Imprimir</span><span className="hidden sm:inline">Imprimir o guardar PDF</span>
          </button>
        </div>
      </div>
      <div className="mx-auto max-w-[210mm] p-3 sm:p-6 print:max-w-none print:p-0">
        <ErrorBox error={q.error} />
        {q.isPending && <p className="p-8 text-center text-sm text-slate-500">Cargando…</p>}
        {e && (
          <PrintFrame top={internal ? '8mm' : '12mm'} bottom={internal ? '8mm' : '12mm'} side="16mm">
            <article className="report relative rounded-lg bg-white px-5 py-6 text-[12px] leading-snug shadow-card sm:px-10 sm:py-8 print:rounded-none print:p-0 print:shadow-none">
              <Watermark page />
              <Head e={e} internal={internal} />
              {internal ? <InternalSheet e={e} /> : <MemberSheet e={e} />}
            </article>
          </PrintFrame>
        )}
      </div>
    </div>
  )
}

function Head({ e, internal }: { e: SavedEval; internal: boolean }) {
  const b = e.boleta
  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b-2 sm:flex-nowrap print:flex-nowrap border-brand-700 pb-3">
        <img src="/logo-cb.jpg" alt={COMPANY.name} className="h-12 w-auto" />
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-bold uppercase">{COMPANY.name}</div>
          <div className="text-[10px] text-slate-600">{COMPANY.address}</div>
        </div>
        <div className="text-[10.5px] text-slate-600 max-sm:w-full sm:text-right print:w-auto print:text-right">N.º {e.id}<br className="max-sm:hidden print:inline" /><span className="sm:hidden print:hidden"> · </span>{fmtDateTime(e.add_time)}</div>
      </header>
      <h1 className="mt-4 text-center text-[16px] font-bold">EVALUACIÓN CREDITICIA</h1>
      {internal && <p className="text-center text-[10.5px] font-semibold text-slate-600">Uso interno: no entregar al socio</p>}

      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 print:grid-cols-2">
        <Data label="Socio">{e.customer_name || '—'}</Data>
        <Data label="DNI">{e.dni}</Data>
        <Data label="Boleta">{b.periodo || 'sin periodo'}{internal && isManual(b) && ' (montos escritos a mano)'}</Data>
        <Data label="UGEL">{b.ugel || '—'}</Data>
        {b.centro_trabajo && <Data label="Centro de trabajo">{b.centro_trabajo}</Data>}
        {(b.cargo || b.situacion) && <Data label="Cargo">{[b.cargo, b.situacion].filter(Boolean).join(' · ')}</Data>}
      </dl>
    </>
  )
}

const TONE: Record<Status, string> = {
  APROBADO: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  REDUCIR: 'border-amber-300 bg-amber-50 text-amber-900',
  SIN_LIQUIDEZ: 'border-red-300 bg-red-50 text-red-900',
}

/** Lo que se entrega al socio: qué salió y cuánto puede pagar. Sin cálculo, descuentos de terceros ni nota. */
function MemberSheet({ e }: { e: SavedEval }) {
  const r = e.result
  const max = Math.max(0, Number(r.capacity)), pays = Number(r.committed), free = Math.max(0, Number(r.available))
  const text: Record<Status, { title: string; body: ReactNode }> = {
    APROBADO: {
      title: 'Puede asumir una cuota nueva',
      body: <>{pays > 0 && <>Además de lo que ya paga a la cooperativa, </>}{pays > 0 ? 'puede' : 'Puede'} pagar hasta <b>{money(free)}</b> cada mes.</>,
    },
    REDUCIR: {
      title: 'Por ahora no puede sumar otra cuota',
      body: <>Lo que ya paga a la cooperativa cubre todo su margen mensual. Un contrato nuevo tendría que reemplazar sus cuotas actuales por una de hasta <b>{money(max)}</b> al mes.</>,
    },
    SIN_LIQUIDEZ: {
      title: 'Por ahora no puede asumir una cuota',
      body: <>Los descuentos que ya tiene en su boleta no dejan margen para una cuota con la cooperativa.</>,
    },
  }
  const p = e.plan
  const ok = p ? p.fits : e.status === 'APROBADO'
  const t = p ? {
    title: p.fits ? <>Pagará <b>{money(p.quota)}</b> al mes durante <b>{months(p.months)}</b></> : <>La cuota de <b>{money(p.quota)}</b> supera lo que puede pagar</>,
    body: p.fits ? (p.refinance ? 'Esta cuota reemplaza a las que paga hoy por los contratos refinanciados.' : pays > 0 ? 'Esta cuota se suma a la que ya paga a la cooperativa.' : null)
      : <>Con su boleta actual, la cuota nueva puede ser de hasta <b>{money(p.limit)}</b> al mes.</>,
  } : text[e.status]
  return (
    <>
      <div className={`mt-5 rounded-md border px-5 py-4 text-center ${TONE[ok ? 'APROBADO' : e.status === 'APROBADO' ? 'REDUCIR' : e.status]}`}>
        <div className="text-[20px] font-bold tracking-wide">{ok ? 'APROBADO' : 'NO APROBADO'}</div>
        <p className="mt-0.5 text-[14px]">{t.title}</p>
        {t.body && <p className="mt-1 text-[12px]">{t.body}</p>}
      </div>

      {p ? <>
        <Heading n={1}>{p.refinance ? 'Detalle de la refinanciación' : 'Detalle del crédito'}</Heading>
        <PlanDetail p={p} />
        <Heading n={2}>{p.fits ? 'Su nueva cuota' : 'Cuota que se evaluó'}</Heading>
        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4 print:grid-cols-4">
          <Box label="Cuota mensual">{money(p.quota)}</Box>
          <Box label="Plazo">{months(p.months)}</Box>
          <Box label="Hoy paga al mes">{money(pays)}</Box>
          <Box label="Pagará en total al mes">{money(p.refinance ? p.quota : pays + Number(p.quota))}</Box>
        </div>
        {Math.round(Number(p.quota) * p.months * 100) !== Math.round(Number(p.total) * 100) && <p className="mt-1 text-[10.5px] text-slate-500">La última cuota puede variar en céntimos.</p>}
      </> : (
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Box label="Cuota mensual máxima">{money(max)}</Box>
          <Box label="Ya paga a la cooperativa">{money(pays)}</Box>
          <Box label="Disponible para cuota nueva">{money(free)}</Box>
        </div>
      )}

      <p className="mt-4 text-[11px] text-slate-600">
        Resultado obtenido con {e.boleta.periodo ? <>su boleta de <span className="lowercase">{e.boleta.periodo}</span></> : 'la boleta presentada'}{p && ' y sus saldos a la fecha de esta hoja'}. Puede cambiar con una boleta más reciente o si cambian sus descuentos.
      </p>
      <Signatures e={e} member />
    </>
  )
}

const months = (k: number) => `${k} ${k === 1 ? 'mes' : 'meses'}`
const Heading = ({ n, children }: { n: number; children: ReactNode }) => (
  <h2 className="mt-5 mb-2 flex items-center gap-2 text-[13px] font-bold"><span className="flex size-5 items-center justify-center rounded-full bg-brand-700 text-[11px] text-white">{n}</span>{children}</h2>
)

/** De qué se compone el crédito propuesto: saldo de cada contrato refinanciado, productos y rebaja. */
function PlanDetail({ p }: { p: SavedPlan }) {
  const off = Number(p.discount) > 0
  const line = 'border-b border-slate-200 [&>td]:px-2 [&>td]:py-1.5 [&>td:last-child]:text-right [&>td:last-child]:whitespace-nowrap [&>td:last-child]:tabular-nums'
  return (
    <table className="avoid-break w-full border-t border-slate-300">
      <tbody>
        {p.credits.map((c) => (
          <tr key={c.contract} className={line}>
            <td>Saldo del contrato <b>{c.contract}</b>{Number(c.installment_amount) > 0 && <span className="text-slate-500"> (hoy paga {money(c.installment_amount)} al mes)</span>}</td>
            <td>{money(c.debt)}</td>
          </tr>
        ))}
        {p.credits.length > 1 && <tr className={`${line} font-semibold`}><td>Saldo refinanciado</td><td>{money(p.carried)}</td></tr>}
        {Number(p.amount) > 0 && <tr className={line}><td>Productos nuevos{off && ' (precio normal)'}</td><td>{money(p.amount)}</td></tr>}
        {off && <tr className={line}><td>Descuento por pagar en {months(p.months)}</td><td>− {money(p.discount)}</td></tr>}
        <tr className="bg-slate-100 text-[13px] font-bold [&>td]:px-2 [&>td]:py-2"><td>Total del crédito nuevo</td><td className="text-right whitespace-nowrap tabular-nums">{money(p.total)}</td></tr>
      </tbody>
    </table>
  )
}

/** Para el personal: de los ingresos a lo disponible, un paso a la vez y con el porqué de cada uno. */
function InternalSheet({ e }: { e: SavedEval }) {
  const r = e.result
  const free = Number(r.available), capacity = Number(r.capacity), ignored = Number(r.ignored_discounts)
  const cb = Number(r.cb_discount), quota = Number(r.system_quota)
  const age = r.checks.age_months

  const steps: Omit<StepProps, 'n'>[] = r.priority_mode ? [
    {
      title: 'Ingresos que se toman en cuenta',
      why: 'Solo cuenta lo que cobra todos los meses. Aguinaldos, bonificaciones y otros pagos no permanentes se quitan, porque no estarán siempre para pagar la cuota.',
      rows: [{ label: 'Total de ingresos de la boleta', value: r.total_income }, { label: 'Ingresos no permanentes', value: r.excluded_income, minus: true, lines: r.lines.excluded }],
      result: 'Ingreso permanente', value: r.valid_income,
    },
    {
      title: 'Descuentos obligatorios',
      why: 'Se restan primero los de ley y los obligatorios, como pensión (AFP u ONP), renta, mandato judicial o Derrama, porque van antes que cualquier deuda.',
      rows: [{ label: 'Ingreso permanente', value: r.valid_income }, { label: 'Descuentos obligatorios', value: r.legal_discounts, minus: true, lines: r.lines.legal }],
      result: 'Sueldo que le queda', value: r.net_after_legal,
    },
    {
      title: 'La mitad es para deudas',
      why: 'Solo el 50 % de lo que le queda puede usarse para pagar deudas. La otra mitad es para sus gastos.',
      rows: [{ label: 'Sueldo que le queda', value: r.net_after_legal }],
      result: 'La mitad (50 %)', value: r.base_capacity,
    },
    {
      title: 'Otras deudas que ya le descuentan',
      why: `De esa mitad se restan los descuentos de bancos, financieras y otros. ${ignored > 0 ? (r.subtract_ignored
        ? 'También los que figuran después del de la cooperativa.'
        : `Los que figuran después del de la cooperativa (${money(ignored)}) no se restaron, porque se cobran después del nuestro.`) : ''}`,
      rows: [
        { label: 'La mitad (50 %)', value: r.base_capacity },
        { label: ignored > 0 ? 'Antes del descuento de la cooperativa' : 'Otros descuentos', value: r.prior_discounts, minus: true, lines: r.lines.prior },
        ...(ignored > 0 && r.subtract_ignored ? [{ label: 'Después del descuento de la cooperativa', value: r.ignored_discounts, minus: true, lines: r.lines.ignored }] : []),
      ],
      result: capacity < 0 ? 'No queda margen para la cooperativa' : 'Cuota máxima con la cooperativa', value: r.capacity,
    },
  ] : [
    {
      title: 'La mitad de sus ingresos',
      why: 'En este modo se toman todos los ingresos de la boleta, sin separar los no permanentes. Solo el 50 % puede usarse para descuentos.',
      rows: [{ label: 'Total de ingresos de la boleta', value: r.total_income }],
      result: 'La mitad (50 %)', value: r.base_capacity,
    },
    {
      title: 'Descuentos que ya tiene',
      why: 'De esa mitad se restan todos los descuentos de la boleta, menos el de la cooperativa, que se ve en el paso siguiente.',
      rows: [{ label: 'La mitad (50 %)', value: r.base_capacity }, { label: 'Descuentos, sin el de la cooperativa', value: r.legal_discounts, minus: true, lines: r.lines.legal }],
      result: capacity < 0 ? 'No queda margen para la cooperativa' : 'Cuota máxima con la cooperativa', value: r.capacity,
    },
  ]
  steps.push({
    title: 'Lo que ya paga a la cooperativa',
    why: cb === 0 && quota === 0 ? 'No tiene cuotas ni descuentos con la cooperativa: todo su margen está libre.'
      : cb === quota ? 'El descuento de la boleta y la cuota registrada en el sistema coinciden.'
      : `En la boleta le descuentan ${money(cb)} y en el sistema su cuota es ${money(quota)}. Se toma la mayor, para no contar como libre algo ya comprometido.`,
    rows: [{ label: capacity < 0 ? 'Margen para la cooperativa' : 'Cuota máxima con la cooperativa', value: r.capacity }, { label: r.committed_source === 'sistema' ? 'Cuota registrada en el sistema' : 'Descuento en la boleta', value: r.committed, minus: true }],
    result: free < 0 ? 'Le falta margen' : 'Disponible para una cuota nueva', value: r.available,
  })

  const p = e.plan
  if (p) steps.push({
    title: `Crédito propuesto: ${p.fits ? 'aprobado' : 'no aprobado'}`,
    why: `${p.refinance ? 'Como refinancia, la cuota nueva reemplaza a las actuales y se compara con la cuota máxima' : 'La cuota nueva se suma a las actuales, así que se compara con lo disponible'} (${money(p.limit)}). ${p.fits ? 'Cabe.' : `Se pasa por ${money(Number(p.quota) - Number(p.limit))}.`}`,
    rows: [
      ...(p.refinance ? [{ label: 'Saldo refinanciado', value: p.carried, note: p.credits.map((c) => `${c.contract} ${money(c.debt)}`).join(' · ') }] : []),
      ...(Number(p.amount) > 0 ? [{ label: 'Productos nuevos', value: p.net, note: Number(p.discount) > 0 ? `${money(p.amount)} menos ${money(p.discount)} por plazo corto` : undefined }] : []),
      { label: 'Total del crédito', value: p.total },
    ],
    result: `Cuota mensual, por ${months(p.months)}`, value: p.quota,
  })

  return (
    <>
      <div className={`mt-4 rounded-md border px-4 py-3 ${TONE[e.status]}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="text-[15px] font-bold">{STATUS_SHORT[e.status]}</span>
          <span className="text-[13px] font-bold tabular-nums">{free < 0 ? 'Se pasa por' : 'Disponible'} {money(Math.abs(free))}</span>
        </div>
        <p className="mt-0.5">
          {e.status === 'APROBADO' ? <>Puede pagar hasta {money(capacity)} al mes con la cooperativa y hoy paga {money(r.committed)}: le quedan <b>{money(free)}</b> para una cuota nueva.</>
            : e.status === 'REDUCIR' ? <>Puede pagar hasta {money(capacity)} al mes con la cooperativa y hoy paga {money(r.committed)}. Solo cabe un contrato nuevo si reemplaza sus cuotas actuales por una de hasta <b>{money(capacity)}</b>.</>
            : <>Sus otros descuentos ya ocupan toda la mitad que podía usar para deudas: no queda nada para la cooperativa.</>}
        </p>
      </div>
      {(r.checks.old || !r.checks.boleta_dni) && (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-800"><AlertTriangle size={13} className="mt-px shrink-0" />
          <span>{r.checks.old && <>La boleta tenía {age} meses al evaluar: conviene pedir una más reciente. </>}{!r.checks.boleta_dni && 'La boleta no trae DNI: confirma que sea del socio.'}</span></p>
      )}

      <h2 className="mt-4 mb-2 text-[13px] font-bold">Cómo se llegó a este resultado</h2>
      <ol className="space-y-1.5">
        {steps.map((s, k) => <Step key={s.title} n={k + 1} {...s} />)}
      </ol>

      {e.note && <div className="avoid-break"><h2 className="mt-4 mb-1 font-bold">Nota del asesor</h2><p className="break-words">{e.note}</p></div>}
      <Signatures e={e} />
    </>
  )
}

interface StepProps {
  n: number; title: string; why: string
  rows: { label: string; value: string; minus?: boolean; lines?: Line[]; note?: string }[]
  result: string; value: string
}
function Step({ n, title, why, rows, result, value }: StepProps) {
  return (
    <li className="avoid-break flex gap-3 border-t border-slate-200 pt-1.5">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[12px] font-bold text-white">{n}</span>
      <div className="grid min-w-0 flex-1 gap-x-5 gap-y-1 sm:grid-cols-[2fr_3fr] print:grid-cols-[2fr_3fr]">
        <div>
          <h3 className="font-bold">{title}</h3>
          <p className="text-[11px] text-slate-600">{why}</p>
        </div>
        <div>
          {rows.map((x) => (
            <div key={x.label} className="py-px">
              <Row label={x.label} value={x.value} minus={x.minus} />
              {!!x.lines?.length && <p className="pr-20 pl-4 text-[10px] break-words text-slate-500">{x.lines.map((l) => `${l.concepto} ${money(l.monto)}`).join(' · ')}</p>}
              {x.note && <p className="pr-20 pl-4 text-[10px] text-slate-500">{x.note}</p>}
            </div>
          ))}
          <div className="border-t border-slate-400 bg-slate-50 py-0.5 font-bold"><Row label={`= ${result}`} value={value} /></div>
        </div>
      </div>
    </li>
  )
}
const Row = ({ label, value, minus }: { label: string; value: string; minus?: boolean }) => (
  <div className="flex justify-between gap-3 px-1"><span className="min-w-0">{minus && '− '}{label}</span><span className="shrink-0 tabular-nums">{minus && Number(value) > 0 && '− '}{money(value)}</span></div>
)

function Signatures({ e, member }: { e: SavedEval; member?: boolean }) {
  return (
    <div className={`avoid-break grid grid-cols-2 gap-12 text-center text-[11px] ${member ? 'mt-20' : 'mt-12'}`}>
      <div className="border-t border-slate-800 pt-1"><b>{e.add_by || 'Asesor'}</b><br />Evaluado por</div>
      {member && <div className="border-t border-slate-800 pt-1"><b>{e.customer_name || 'Socio'}</b><br />DNI {e.dni}</div>}
    </div>
  )
}

const Data = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500">{label}</dt><dd className="min-w-0 font-medium">{children}</dd></div>
)
const Box = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col justify-between rounded border border-slate-300 px-2 py-2"><div className="text-[10px] text-slate-500">{label}</div><div className="text-[14px] font-bold tabular-nums">{children}</div></div>
)
