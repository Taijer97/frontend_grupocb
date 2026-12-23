import { REPORT_KEY } from './cache'
import { MONTHS, fmtDate, money } from './format'
import type { PendingInstallment, ProcessLine, ProcessResult, UgelImport } from './types'

/** Reporte final de «Procesar pagos»: lo que se cobró, lo que faltó, lo que sobró y lo que quedó sin cobrar.
 *  Se arma en la pantalla con la respuesta del servidor (qué pasó con cada cuota), lo importado de la UGEL y las
 *  cuotas de la lista que no se procesaron. El mismo modelo se muestra, se imprime y se pasa a Excel. */

export type Cell = string | number | null
export interface Column { label: string; money?: boolean }
/** Columnas cortas que no deben partirse en dos líneas. */
export const NOWRAP = new Set(['Cód. modular', 'DNI', 'Socio', 'Cliente', 'Nombre en el archivo', 'Contrato', 'Cuota', 'Vence', 'Fecha de pago', 'Convenio'])
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'muted'
export interface ReportSection {
  key: string
  title: string
  hint: string
  tone: Tone
  columns: Column[]
  rows: Cell[][]
  total?: Cell[]
}
export interface SummaryItem { label: string; value: string | number; money?: boolean }
export interface ProcessReport {
  version: 2
  created_at: string
  by: string
  title: string
  subtitle: string
  kpis: { label: string; value: number; tone: Tone; hint: string }[]
  summary: SummaryItem[]
  sections: ReportSection[]
}

const n = (v: string | number | null | undefined) => Number(v ?? 0)
const r2 = (v: number) => Math.round(v * 100) / 100
const sum = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0))
/** «1 cuota», «2 cuotas» */
const pl = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
/** «Se sumó S/ 130.48 a la cuota 19 (06/10/2027) · S/ 290.51 a la cuota nueva 20 (06/11/2027)» */
const carried = (l: ProcessLine) => l.carried_to.map((c) =>
  `${money(c.amount)} ${c.new ? 'a la cuota nueva' : 'sumado a la cuota'} ${c.num} (${fmtDate(c.date)})`).join(' · ')
const cuota = (num: number, additional: boolean) => `${num}${additional ? 'A' : ''}`

export function buildProcessReport({ result, imported, unprocessed, period, scope, by }: {
  result: ProcessResult
  imported: UgelImport | null
  unprocessed: PendingInstallment[]
  period: string
  scope: string
  by: string
}): ProcessReport {
  const lines = [...result.lines].sort((a, b) => a.customer.localeCompare(b.customer) || a.due.localeCompare(b.due) || a.num - b.num)
  const short = lines.filter((l) => n(l.shortfall) > 0)
  const full = lines.filter((l) => l.outcome === 'paid')
  // Los socios que no figuran en el archivo de la UGEL van en su propia sección: no se cuentan dos veces
  const missingIds = new Set(imported?.missing.map((m) => m.customer_id) ?? [])
  const pendingLeft = unprocessed.filter((r) => n(r.pending) > 0 && !missingIds.has(r.customer_id))
    .sort((a, b) => a.customer.localeCompare(b.customer) || a.date.localeCompare(b.date))
  const paidCredits = [...new Map(lines.filter((l) => l.credit_paid).map((l) => [`${l.kind}:${l.credit_id}`, l])).values()]

  const sections: ReportSection[] = []
  sections.push({
    key: 'shortfall', title: 'Cuotas con faltante', tone: 'warn',
    hint: 'Se cobró menos de lo que debía. Con «Cerrar», el faltante completó la última cuota adicional hasta la cuota normal y lo que sobró pasó a una cuota nueva; si no, la cuota sigue abierta.',
    columns: [{ label: 'Socio' }, { label: 'Cód. modular' }, { label: 'Contrato' }, { label: 'Cuota' }, { label: 'Vence' },
      { label: 'Debía', money: true }, { label: 'Cobrado', money: true }, { label: 'Descuento', money: true },
      { label: 'Faltante', money: true }, { label: 'Qué pasó' }],
    rows: short.map((l) => [l.customer, l.codmod, l.contract, cuota(l.num, l.additional), fmtDate(l.due), n(l.pending_before),
      n(l.payment), n(l.discount), n(l.shortfall),
      l.outcome === 'carried' ? carried(l) : 'Sigue abierta con saldo']),
    total: ['TOTAL', null, null, null, null, sum(short.map((l) => n(l.pending_before))), sum(short.map((l) => n(l.payment))),
      sum(short.map((l) => n(l.discount))), sum(short.map((l) => n(l.shortfall))), null],
  })
  sections.push({
    key: 'unprocessed', title: imported ? 'Cuotas del mes sin descuento' : 'Cuotas de la lista sin procesar', tone: 'bad',
    hint: imported
      ? 'Cuotas del mes de los socios del archivo que no recibieron nada y no se procesaron: siguen abiertas.'
      : 'Cuotas que estaban en la lista con saldo y no se marcaron: siguen abiertas.',
    columns: [{ label: 'Socio' }, { label: 'Cód. modular' }, { label: 'Contrato' }, { label: 'Cuota' }, { label: 'Vence' },
      { label: 'Convenio' }, { label: 'Por cobrar', money: true }],
    rows: pendingLeft.map((r) => [r.customer, r.codmod, r.contract, cuota(r.num, r.additional), fmtDate(r.date), r.agreement, n(r.pending)]),
    total: ['TOTAL', null, null, null, null, null, sum(pendingLeft.map((r) => n(r.pending)))],
  })

  // Conciliación con el archivo de la UGEL: con lo realmente cobrado a cada socio en este proceso
  let excessTotal = 0
  const ugelSummary: SummaryItem[] = []
  if (imported) {
    const paidBy = new Map<number, number>()
    for (const l of lines) paidBy.set(l.customer_id, (paidBy.get(l.customer_id) ?? 0) + n(l.payment))
    const excess: Cell[][] = [], over: Cell[][] = [], notFound: Cell[][] = []
    for (const f of [...imported.lines].sort((a, b) => a.name.localeCompare(b.name))) {
      if (f.customer_id === null) { notFound.push([f.codmod, f.name, n(f.amount)]); continue }
      const applied = r2(paidBy.get(f.customer_id) ?? 0)
      const diff = r2(n(f.amount) - applied)
      const why = f.status === 'no_debt' ? 'No tenía cuotas por cobrar' : applied === 0 ? 'No se aplicó a ninguna cuota' : 'Descontaron más que su deuda'
      if (diff > 0) excess.push([f.codmod, f.name, f.customer, n(f.amount), applied, diff, why])
      if (diff < 0) over.push([f.codmod, f.name, f.customer, n(f.amount), applied, -diff])
    }
    excessTotal = sum(excess.map((e) => e[5] as number)) + sum(notFound.map((e) => e[2] as number))
    sections.push({
      key: 'excess', title: 'Descontado de más (exceso)', tone: 'info',
      hint: 'La UGEL descontó más de lo que se aplicó a sus cuotas: hay que devolverlo o dejarlo a cuenta.',
      columns: [{ label: 'Cód. modular' }, { label: 'Nombre en el archivo' }, { label: 'Socio' }, { label: 'Descontado', money: true },
        { label: 'Aplicado', money: true }, { label: 'Exceso', money: true }, { label: 'Motivo' }],
      rows: excess,
      total: ['TOTAL', null, null, sum(excess.map((e) => e[3] as number)), sum(excess.map((e) => e[4] as number)), sum(excess.map((e) => e[5] as number)), null],
    })
    sections.push({
      key: 'not_found', title: 'No encontrados en el sistema', tone: 'bad',
      hint: 'Códigos modulares del archivo que no corresponden a ningún socio: su descuento no se aplicó.',
      columns: [{ label: 'Cód. modular' }, { label: 'Nombre en el archivo' }, { label: 'Descontado', money: true }],
      rows: notFound, total: ['TOTAL', null, sum(notFound.map((e) => e[2] as number))],
    })
    if (over.length) sections.push({
      key: 'over', title: 'Cobrado más de lo descontado', tone: 'warn',
      hint: 'A estos socios se les registró más de lo que figura en el archivo (montos cambiados a mano): revísalo.',
      columns: [{ label: 'Cód. modular' }, { label: 'Nombre en el archivo' }, { label: 'Socio' }, { label: 'Descontado', money: true },
        { label: 'Cobrado', money: true }, { label: 'Diferencia', money: true }],
      rows: over,
    })
    sections.push({
      key: 'missing', title: 'Socios que no figuran en el archivo', tone: 'bad',
      hint: 'Tienen cuotas del mes en estos convenios, pero la UGEL no les descontó nada.',
      columns: [{ label: 'Socio' }, { label: 'Cód. modular' }, { label: 'Convenio' }, { label: 'Deuda del mes', money: true }],
      rows: imported.missing.map((m) => [m.customer, m.codmod, m.agreement, n(m.pending)]),
      total: ['TOTAL', null, null, sum(imported.missing.map((m) => n(m.pending)))],
    })
    ugelSummary.push(
      { label: 'Registros del archivo', value: imported.file_count },
      { label: 'Descontado por la UGEL', value: n(imported.file_total), money: true },
      { label: 'Exceso / sin aplicar', value: r2(excessTotal), money: true },
      { label: 'No encontrados en el sistema', value: `${notFound.length} · ${money(sum(notFound.map((e) => e[2] as number)))}` },
      { label: 'Socios con exceso', value: excess.length },
      { label: 'Socios que no figuran en el archivo', value: `${imported.missing.length} · ${money(sum(imported.missing.map((m) => n(m.pending))))}` },
    )
  }

  sections.push({
    key: 'paid_credits', title: 'Créditos y préstamos cancelados', tone: 'ok',
    hint: 'Con este proceso ya no les queda saldo.',
    columns: [{ label: 'Contrato' }, { label: 'Socio' }, { label: 'Cód. modular' }],
    rows: paidCredits.map((l) => [l.contract, l.customer, l.codmod]),
  })
  sections.push({
    key: 'full', title: 'Cuotas pagadas completas', tone: 'ok', hint: 'Quedaron cerradas sin saldo.',
    columns: [{ label: 'Socio' }, { label: 'Cód. modular' }, { label: 'Contrato' }, { label: 'Cuota' }, { label: 'Vence' },
      { label: 'Cobrado', money: true }, { label: 'Descuento', money: true }],
    rows: full.map((l) => [l.customer, l.codmod, l.contract, cuota(l.num, l.additional), fmtDate(l.due), n(l.payment), n(l.discount)]),
    total: ['TOTAL', null, null, null, null, sum(full.map((l) => n(l.payment))), sum(full.map((l) => n(l.discount)))],
  })
  sections.push({
    key: 'all', title: 'Detalle de cuotas procesadas', tone: 'muted', hint: 'Todas las cuotas de este proceso.',
    columns: [{ label: 'Socio' }, { label: 'Cód. modular' }, { label: 'DNI' }, { label: 'Convenio' }, { label: 'Contrato' }, { label: 'Cuota' },
      { label: 'Vence' }, { label: 'Fecha de pago' }, { label: 'Debía', money: true }, { label: 'Cobrado', money: true },
      { label: 'Descuento', money: true }, { label: 'Faltante', money: true }, { label: 'Resultado' }, { label: 'Nota' }],
    rows: lines.map((l) => [l.customer, l.codmod, l.dni, l.agreement, l.contract, cuota(l.num, l.additional), fmtDate(l.due), fmtDate(l.date),
      n(l.pending_before), n(l.payment), n(l.discount), n(l.shortfall),
      l.outcome === 'paid' ? 'Pagada' : l.outcome === 'carried' ? `Faltante: ${carried(l)}` : 'Abierta con saldo', l.note]),
    total: ['TOTAL', null, null, null, null, null, null, null, sum(lines.map((l) => n(l.pending_before))), sum(lines.map((l) => n(l.payment))),
      sum(lines.map((l) => n(l.discount))), sum(lines.map((l) => n(l.shortfall))), null, null],
  })

  const shortTotal = sum(short.map((l) => n(l.shortfall)))
  const leftTotal = sum(pendingLeft.map((r) => n(r.pending)))
  const missingTotal = imported ? sum(imported.missing.map((m) => n(m.pending))) : 0
  return {
    version: 2,
    created_at: new Date().toISOString(),
    by,
    title: 'Reporte de proceso de pagos',
    subtitle: `${imported ? `Reporte ${imported.entity ?? 'UGEL'}` : 'Proceso manual'} · ${period} · ${scope}`,
    kpis: [
      { label: 'Cobrado', value: n(result.payment_amount), tone: 'ok', hint: `${pl(result.payments, 'pago', 'pagos')} en ${pl(result.processed, 'cuota', 'cuotas')}` },
      { label: 'Faltante', value: r2(shortTotal + missingTotal), tone: 'warn',
        hint: imported ? `${pl(short.length, 'cuota', 'cuotas')} con faltante · ${pl(imported.missing.length, 'socio', 'socios')} sin descuento`
          : `${pl(short.length, 'cuota cobrada', 'cuotas cobradas')} de menos` },
      { label: 'Sin cobrar', value: leftTotal, tone: 'bad',
        hint: `${pl(pendingLeft.length, 'cuota', 'cuotas')} ${imported ? 'del mes sin descuento' : 'de la lista sin procesar'}` },
      ...(imported ? [{ label: 'Exceso / sin aplicar', value: r2(excessTotal), tone: 'info' as Tone, hint: 'descontado que no se aplicó a cuotas' }] : []),
      ...(n(result.discount_amount) > 0 ? [{ label: 'Descuentos', value: n(result.discount_amount), tone: 'muted' as Tone, hint: 'condonaciones registradas' }] : []),
    ],
    summary: [
      { label: 'Cuotas procesadas', value: result.processed },
      { label: 'Pagos registrados', value: result.payments },
      { label: 'Total cobrado', value: n(result.payment_amount), money: true },
      { label: 'Descuentos (condonación)', value: n(result.discount_amount), money: true },
      { label: 'Cuotas pagadas completas', value: full.length },
      { label: 'Cuotas con faltante', value: `${short.length} · ${money(shortTotal)}` },
      { label: 'Faltante pasado a cuotas adicionales', value: `${result.carried_over} · ${money(result.carried_amount)}` },
      { label: 'Cuotas que siguen abiertas con saldo', value: short.filter((l) => l.outcome === 'open').length },
      { label: imported ? 'Cuotas del mes sin descuento' : 'Cuotas de la lista sin procesar', value: `${pendingLeft.length} · ${money(leftTotal)}` },
      { label: 'Créditos cancelados', value: result.credits_paid },
      ...(result.loans_paid ? [{ label: 'Préstamos personales finalizados', value: result.loans_paid }] : []),
      ...ugelSummary,
    ],
    sections,
  }
}

// Trae nombres, DNI y montos: dura lo que esta pestaña y se borra al cerrar sesión (wipeCache)
const STORE_KEY = REPORT_KEY

const keyOf = (mode: 'credit' | 'loan') => (mode === 'loan' ? `${STORE_KEY}.loans` : STORE_KEY)

export function saveProcessReport(r: ProcessReport, mode: 'credit' | 'loan' = 'credit') {
  try { sessionStorage.setItem(keyOf(mode), JSON.stringify(r)) } catch { /* sin espacio: el reporte se ve igual en pantalla */ }
}

export function loadProcessReport(mode: 'credit' | 'loan' = 'credit'): ProcessReport | null {
  try {
    const r = JSON.parse(sessionStorage.getItem(keyOf(mode)) ?? 'null')
    return r?.version === 2 ? r : null
  } catch { return null }
}

/** Cuerpo para /collections/process-report.xlsx */
export function reportToXlsxBody(r: ProcessReport) {
  return {
    title: r.title,
    subtitle: `${r.subtitle} · Procesado por ${r.by} el ${new Date(r.created_at).toLocaleString('es-PE')}`,
    summary: r.summary.map((x) => ({ label: x.label, value: x.value, money: !!x.money })),
    sections: r.sections.filter((s) => s.rows.length).map((s) => ({
      title: s.title, columns: s.columns.map((c) => c.label),
      money_columns: s.columns.flatMap((c, i) => (c.money ? [i] : [])), rows: s.rows, total_row: s.total ?? null,
    })),
  }
}

export const periodLabel = (year: number, month: number) => `${MONTHS[month - 1]} ${year}`
