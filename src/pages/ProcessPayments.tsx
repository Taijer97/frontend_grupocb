import CountUp from '../components/CountUp'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarCheck, CheckCircle2, CircleDollarSign, CircleSlash, ExternalLink, FileText, FileUp, Info, X } from 'lucide-react'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import CollectionFilters, { defaultFilters, filterQuery, type CollectionFilterValues } from '../components/CollectionFilters'
import FormFooter from '../components/FormFooter'
import RegisterProgress from '../components/RegisterProgress'
import { cents, fromCents } from '../components/SaleLines'
import { Button, EmptyRow, ErrorBox, Input, Modal, PageHeader, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { MONTHS, fmtDate, money } from '../lib/format'
import { useAfterStamp, withMinTime } from '../lib/registerProgress'
import { toast } from '../lib/toast'
import type { PendingInstallment, PendingList, ProcessResult, UgelImport } from '../lib/types'
import UgelImportPanel from '../components/UgelImportPanel'
import { useAuth } from '../lib/auth'
import { buildProcessReport, loadProcessReport, saveProcessReport, type ProcessReport } from '../lib/processReport'
import { UI, useCan } from '../lib/permissions'

/** La misma pantalla sirve para créditos (Cobranzas) y para préstamos personales, cada una con su API y permisos. */
export type ProcessMode = 'credit' | 'loan'
const MODES = {
  credit: {
    api: '/collections', path: '/cobranzas/procesar-pagos', title: 'Procesar pagos', keys: ['collections', 'credits', 'count'],
    subtitle: 'Registra lo cobrado de las cuotas del mes: descuento por planilla, oficina o judicial.',
  },
  loan: {
    api: '/ploans/collect', path: '/prestamos/procesar', title: 'Procesar pagos de préstamos', keys: ['ploans'],
    subtitle: 'Registra lo cobrado de las cuotas de préstamos personales del mes: planilla, oficina o judicial.',
  },
} as const

/** Filas que se dibujan de una vez; al bajar se agregan más. Los totales y «Elegir todas» usan siempre la lista completa. */
const CHUNK = 100

interface Edit { pay: string; disc: string; close: boolean; date: string; note: string; selected: boolean }

const initial = (r: PendingInstallment): Edit =>
  ({ pay: r.pending, disc: '0', close: true, date: r.date.slice(0, 10), note: '', selected: false })

/** Ediciones iniciales tras importar el reporte de la UGEL: lo descontado ya repartido y elegido. */
function fromImport(imp: UgelImport): Record<number, Edit> {
  const note = `Reporte UGEL ${String(imp.month).padStart(2, '0')}-${imp.year}`
  const out: Record<number, Edit> = {}
  for (const r of imp.rows) {
    const amount = imp.suggested[r.id]
    out[r.id] = amount
      ? { pay: amount, disc: '0', close: true, date: imp.report_date ?? r.date.slice(0, 10), note, selected: true }
      : { ...initial(r), pay: '0', date: imp.report_date ?? r.date.slice(0, 10), note }
  }
  return out
}

/** Lee el archivo como Latin-1 (así lo genera la UGEL) y lo envía al servidor. */
async function importUgel(file: File, base: string) {
  if (file.size > 4_000_000) throw new Error('El archivo es demasiado grande para ser un reporte de la UGEL')
  const content = new TextDecoder('windows-1252').decode(await file.arrayBuffer())
  return api<UgelImport>(`${base}/import-ugel`, { method: 'POST', body: { filename: file.name, content } })
}

/** Problema de una fila elegida, o null si está bien. */
function rowProblem(r: PendingInstallment, e: Edit): string | null {
  const pay = cents(e.pay), disc = cents(e.disc)
  if (pay < 0 || disc < 0) return 'Montos negativos'
  if (pay + disc > cents(r.pending)) return 'Supera lo pendiente'
  if (r.kind === 'loan' && disc > 0) return 'Préstamo: sin descuento'
  if (pay + disc === 0 && !e.close) return 'Monto 0 sin cerrar'
  if (!e.date) return 'Falta la fecha'
  return null
}

export default function ProcessPayments({ mode = 'credit' }: { mode?: ProcessMode }) {
  const cfg = MODES[mode]
  const loans = mode === 'loan'
  const canAdd = useCan()([loans ? UI.prestamosPagos : UI.procesarPagos], 'add')
  const qc = useQueryClient()
  const [filters, setFilters] = useState<CollectionFilterValues>(defaultFilters)
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim(), 400)
  const [overdue, setOverdue] = useState(loans)  // en préstamos los atrasos son frecuentes
  // Préstamos: por defecto se ven todos los vigentes con su próxima cuota, venza en el mes que sea
  const [allActive, setAllActive] = useState(loans)
  const [showDiscount, setShowDiscount] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState<ProcessReport | null>(null)
  const [hasLast, setHasLast] = useState(() => loadProcessReport(mode) !== null)
  const { user } = useAuth()
  const navigate = useNavigate()
  const [bulkDate, setBulkDate] = useState('')
  const [imported, setImported] = useState<UgelImport | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const list = useQuery({
    queryKey: [cfg.keys[0], 'pending', filters, q, overdue, allActive],
    queryFn: () => api<PendingList>(`${cfg.api}/pending`, { query: { ...filterQuery(filters), q, include_overdue: overdue, next_only: allActive || undefined } }),
    enabled: !imported,
  })
  const rows = useMemo(() => imported?.rows ?? list.data?.data ?? [], [imported, list.data])

  const doImport = useMutation({
    mutationFn: (f: File) => importUgel(f, cfg.api),
    onSuccess: (r) => {
      setImported(r)
      toast.success(`Reporte de ${MONTHS[r.month - 1]} ${r.year} leído`, `${r.file_count} registros · ${money(r.file_total)}`)
    },
    onError: (e) => toast.error('No se pudo importar', e instanceof Error ? e.message : undefined),
  })

  // Ediciones por cuota; se reinician cuando llega una lista nueva o un reporte importado
  const source = imported ?? list.data
  const [edits, setEdits] = useState<Record<number, Edit>>({})
  const [lastSource, setLastSource] = useState(source)
  const [limit, setLimit] = useState(CHUNK)
  // Mientras no llega nada no se toca lo elegido. Si la misma lista se actualizó (otra persona cobró, se volvió a esta
  // pestaña), se conserva lo de las cuotas cuyo pendiente no cambió; con otros filtros se empieza de nuevo.
  const listKey = JSON.stringify([filters, q, overdue, allActive])
  const [lastKey, setLastKey] = useState(listKey)
  if (source && source !== lastSource) {
    const before = !imported && lastSource && 'data' in lastSource && lastKey === listKey
      ? new Map(lastSource.data.map((r) => [r.id, r.pending])) : null
    setLastSource(source)
    setLastKey(listKey)
    if (before) {
      setEdits((all) => Object.fromEntries(rows.filter((r) => all[r.id] && before.get(r.id) === r.pending).map((r) => [r.id, all[r.id]])))
    } else {
      setLimit(CHUNK)
      setEdits(imported ? fromImport(imported) : {})
    }
  }
  // Un solo objeto inicial por fila: así, al editar una, las demás no se vuelven a dibujar
  const initials = useMemo(() => new Map(rows.map((r) => [r.id, initial(r)])), [rows])
  const editOf = useCallback((r: PendingInstallment) => edits[r.id] ?? initials.get(r.id) ?? initial(r), [edits, initials])
  const change = useCallback((r: PendingInstallment, patch: Partial<Edit>) =>
    setEdits((all) => ({ ...all, [r.id]: { ...(all[r.id] ?? initial(r)), ...patch } })), [])

  // Agrega filas poco antes de llegar al final (en la computadora se desplaza la tabla; en el celular, la página)
  const box = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLDivElement>(null)
  const hidden = Math.max(0, rows.length - limit)
  useEffect(() => {
    if (!hidden || !more.current || !box.current) return
    const root = getComputedStyle(box.current).overflowY === 'auto' ? box.current : null
    const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setLimit((n) => n + CHUNK) },
      { root, rootMargin: '600px 0px' })
    seen.observe(more.current)
    return () => seen.disconnect()
  }, [hidden])

  const selected = rows.filter((r) => editOf(r).selected)
  const allSelected = rows.length > 0 && selected.length === rows.length
  const setAll = (patch: (r: PendingInstallment) => Partial<Edit>, only = true) =>
    setEdits((all) => {
      const next = { ...all }
      for (const r of rows) {
        const e = next[r.id] ?? initial(r)
        if (!only || e.selected) next[r.id] = { ...e, ...patch(r) }
      }
      return next
    })

  const totals = selected.reduce((t, r) => {
    const e = editOf(r)
    const left = cents(r.pending) - cents(e.pay) - cents(e.disc)
    return {
      pay: t.pay + cents(e.pay), disc: t.disc + cents(e.disc),
      carry: t.carry + (left > 0 && e.close ? 1 : 0), carryAmount: t.carryAmount + (left > 0 && e.close ? left : 0),
    }
  }, { pay: 0, disc: 0, carry: 0, carryAmount: 0 })
  const invalid = selected.filter((r) => rowProblem(r, editOf(r)))

  // Animación: guarda sus propias cifras, porque al terminar la lista se recarga y la selección se vacía
  const [progress, setProgress] = useState<{ done: boolean; count: number; details: string[] } | null>(null)
  const afterStamp = useAfterStamp()
  const sending = useRef(false) // candado inmediato: un doble clic llega antes de que la pantalla se redibuje
  const process = useMutation({
    onMutate: () => {
      setConfirming(false)
      setProgress({ done: false, count: selected.length, details: [
        `Cobrado ${money(fromCents(totals.pay))}`,
        ...(totals.disc > 0 ? [`Descuento ${money(fromCents(totals.disc))}`] : []),
        ...(totals.carry > 0 ? [`${totals.carry} a cuota adicional`] : []),
      ] })
    },
    onSettled: () => { sending.current = false },
    onError: () => {
      setProgress(null)
      setConfirming(true) // el motivo sale en la ventana de confirmación
    },
    mutationFn: () => withMinTime(api<ProcessResult>(`${cfg.api}/process`, {
      method: 'POST',
      body: {
        items: selected.map((r) => {
          const e = editOf(r)
          return { installment_id: r.id, payment: fromCents(cents(e.pay)), discount: fromCents(cents(e.disc)), date: e.date,
            note: e.note || null, close: e.close }
        }),
      },
    })),
    onSuccess: (r) => {
      const chosen = new Set(selected.map((x) => x.id))
      const report = buildProcessReport({
        result: r, imported, by: user?.fullname ?? '—', period,
        unprocessed: rows.filter((x) => !chosen.has(x.id)),
        scope: imported ? (imported.agreements.length ? `Convenios ${imported.agreements.join(', ')}` : 'Convenios no identificados')
          : `${r.processed} cuota${r.processed === 1 ? '' : 's'} elegida${r.processed === 1 ? '' : 's'} de ${rows.length} en la lista`,
      })
      saveProcessReport(report, mode)
      setHasLast(true)
      setProgress((p) => p && { ...p, done: true })
      afterStamp(() => { setProgress(null); setResult(report) }) // después del sello, el resumen
      setImported(null)
      for (const k of cfg.keys) qc.invalidateQueries({ queryKey: [k] })
    },
  })

  const problems = [
    selected.length === 0 && 'Marca las cuotas que vas a procesar',
    invalid.length > 0 && `${invalid.length} cuota${invalid.length === 1 ? '' : 's'} con montos por revisar`,
  ].filter(Boolean) as string[]

  const period = imported ? `${MONTHS[imported.month - 1]} ${imported.year}` : `${MONTHS[filters.month - 1]} ${filters.year}`
  const summary = list.data?.summary

  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); process.reset(); setConfirming(true) }}>
      <PageHeader title={cfg.title} subtitle={cfg.subtitle}
        actions={<>
          {hasLast && <Link to={`${cfg.path}/reporte`}><Button type="button" variant="secondary"><FileText size={16} /> Último reporte</Button></Link>}
          <input ref={fileInput} type="file" accept=".txt,.lis,.prn,text/plain" className="hidden" onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) doImport.mutate(f)
          }} />
          {imported
            ? <Button type="button" variant="secondary" onClick={() => setImported(null)}><X size={15} /> Salir de la importación</Button>
            : canAdd && <Button type="button" variant="secondary" disabled={doImport.isPending} onClick={() => fileInput.current?.click()}
                title="Reporte de descuentos que devuelve la UGEL (REM009, «Reporte de utilidad»)">
                <FileUp size={15} /> {doImport.isPending ? 'Leyendo y cruzando…' : 'Importar reporte UGEL'}
              </Button>}
        </>} />
      {imported ? <UgelImportPanel data={imported} /> : <CollectionFilters hideStore={loans} value={filters} onChange={setFilters} search={search} onSearch={setSearch} extra={<>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="accent-brand-600" checked={overdue || allActive} disabled={allActive} onChange={(e) => setOverdue(e.target.checked)} />
          Incluir cuotas atrasadas de meses anteriores
        </label>
        {loans && (
          <label className="flex items-center gap-2 text-sm text-slate-600" title="Una fila por préstamo vigente (En curso o Aplazado) con su próxima cuota por cobrar, atrasada, del mes o futura">
            <input type="checkbox" className="accent-brand-600" checked={allActive} onChange={(e) => setAllActive(e.target.checked)} />
            Todos los préstamos vigentes (próxima cuota de cada uno, sin importar el mes)
          </label>
        )}
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="accent-brand-600" checked={showDiscount} onChange={(e) => setShowDiscount(e.target.checked)} />
          {loans ? 'Mostrar nota' : 'Mostrar descuento y nota'}
        </label>
      </>} />}
      {imported && (
        <label className="mb-3 flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="accent-brand-600" checked={showDiscount} onChange={(e) => setShowDiscount(e.target.checked)} />
          {loans ? 'Mostrar nota' : 'Mostrar descuento y nota'}
        </label>
      )}

      <ErrorBox error={list.error} />

      {summary && !imported && (
        <div className="mb-3 stat-grid grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label={allActive ? 'Préstamos vigentes · próxima cuota' : `Cuotas por cobrar · ${period}`} value={summary.count.toLocaleString('es-PE')} hint={`${summary.customers.toLocaleString('es-PE')} socios`} />
          <Stat label="Monto de las cuotas" value={money(summary.amount)} />
          <Stat label="Pendiente de cobro" value={money(summary.pending)} strong />
        </div>
      )}
      {!imported && list.data?.truncated && (
        <p className="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertTriangle size={16} /> Se muestran las primeras 3 000 cuotas. Filtra por convenio{loans ? '' : ' o tienda'} para ver el resto.
        </p>
      )}

      <div data-tour="cobros-acciones" className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="mr-1 text-slate-500">{selected.length ? `${selected.length} elegida${selected.length === 1 ? '' : 's'}:` : 'Marca cuotas para procesarlas.'}</span>
        <Button type="button" variant="secondary" disabled={!selected.length} onClick={() => setAll((r) => ({ pay: r.pending }))}>
          <CircleDollarSign size={15} /> Pagar lo pendiente
        </Button>
        <Button type="button" variant="secondary" disabled={!selected.length} onClick={() => setAll(() => ({ pay: '0' }))} title="No se descontó: la cuota pasa completa a una adicional si está marcada «Cerrar»">
          <CircleSlash size={15} /> Pagar 0.00
        </Button>
        <span className="flex items-center gap-1 max-sm:w-full">
          <Input type="date" className="w-40 max-sm:!w-auto max-sm:flex-1" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)} aria-label="Fecha de pago para las elegidas" />
          <Button type="button" variant="secondary" disabled={!selected.length || !bulkDate} onClick={() => setAll(() => ({ date: bulkDate }))}>
            <CalendarCheck size={15} /> Aplicar fecha
          </Button>
        </span>
      </div>

      <label className="mb-2 flex items-center gap-2 text-sm sm:hidden">
        <input type="checkbox" className="size-4 accent-brand-600" checked={allSelected}
          onChange={(e) => setAll(() => ({ selected: e.target.checked }), false)} /> Elegir todas
      </label>
      <div ref={box} data-tour="cobros-lista" className="rounded-xl border border-slate-200 bg-surface shadow-card sm:max-h-[62vh] sm:overflow-auto">
        <table className="rtable w-full text-sm">
          <thead className="sticky top-0 z-[1] border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="w-10 px-3 py-2">
                <input type="checkbox" className="accent-brand-600" aria-label="Elegir todas" checked={allSelected}
                  onChange={(e) => setAll(() => ({ selected: e.target.checked }), false)} />
              </th>
              <th className="px-3 py-2">Socio</th>
              <th className="px-3 py-2">Contrato · cuota</th>
              <th className="px-3 py-2">Vence</th>
              <th className="px-3 py-2 text-right">Pendiente</th>
              <th className="px-3 py-2 text-right">A cobrar</th>
              {showDiscount && <th className="px-3 py-2 text-right">Descuento</th>}
              <th className="px-3 py-2">Fecha de pago</th>
              {showDiscount && <th className="px-3 py-2">Nota</th>}
              <th className="px-3 py-2 text-center" title="Si queda saldo, se cierra la cuota: el saldo completa la última cuota adicional y lo que sobra va a una nueva">Cerrar</th>
            </tr>
          </thead>
          <tbody className={!imported && list.isFetching ? 'opacity-60' : ''}>
            {rows.slice(0, limit).map((r) => <Row key={r.id} row={r} edit={editOf(r)} onChange={change} showDiscount={showDiscount} />)}
            {source && rows.length === 0 && <EmptyRow cols={showDiscount ? 10 : 8}>{imported ? 'Ningún socio del reporte tiene cuotas por cobrar.' : `No hay cuotas por cobrar en ${period} con esos filtros.`}</EmptyRow>}
            {!imported && list.isPending && <SkeletonRows cols={8} />}
          </tbody>
        </table>
        {hidden > 0 && (
          <div ref={more} className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-slate-100 px-3 py-3 text-xs text-slate-500">
            Se ven {limit.toLocaleString('es-PE')} de {rows.length.toLocaleString('es-PE')} cuotas; baja para ver más.
            <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setLimit(rows.length)}>Mostrar todas</button>
          </div>
        )}
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500">
        <Info size={14} className="mt-px shrink-0" />
        {loans
          ? 'Si una cuota queda con saldo y está marcada «Cerrar», el saldo pasa a una cuota nueva un mes después de la última del préstamo. Sin marcar, queda abierta como «Pagada parcialmente». Los préstamos no tienen descuento.'
          : 'Si una cuota queda con saldo y está marcada «Cerrar», el saldo se suma a la última cuota adicional hasta completar la cuota normal, y lo que sobra pasa a una cuota adicional nueva al final del cronograma. Sin marcar, queda abierta con pago parcial.'}
      </p>

      {!canAdd ? <p className="mt-4 text-sm text-slate-500">Solo lectura: tu rol puede ver las cuotas, pero no registrar pagos.</p> : <FormFooter problems={problems} busy={process.isPending} label={`Procesar ${selected.length || ''} cuota${selected.length === 1 ? '' : 's'}`}
        dirty={selected.length > 0}
        summary={selected.length > 0 && <span className="flex flex-wrap gap-x-4">
          <span>Cobrado <b className="tabular-nums">{money(fromCents(totals.pay))}</b></span>
          {totals.disc > 0 && <span>Descuento <b className="tabular-nums">{money(fromCents(totals.disc))}</b></span>}
          {totals.carry > 0 && <span className="text-amber-700">{totals.carry} a cuota adicional</span>}
        </span>} />}

      <Modal title="Confirmar proceso" open={confirming} onClose={() => setConfirming(false)} footer={<>
        <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>Cancelar</Button>
        <Button type="button" disabled={process.isPending || progress !== null} onClick={() => {
          if (sending.current) return
          sending.current = true
          process.mutate()
        }}>
          Sí, procesar
        </Button>
      </>}>
        <ErrorBox error={process.error} />
        <p className="mb-3 text-sm text-slate-600">Se registrará lo siguiente. No se puede deshacer desde esta pantalla.</p>
        <dl className="space-y-1.5 text-sm">
          <Line label="Cuotas a procesar" value={String(selected.length)} />
          <Line label="Total cobrado" value={money(fromCents(totals.pay))} strong />
          {totals.disc > 0 && <Line label="Descuentos (condonación)" value={money(fromCents(totals.disc))} />}
          {totals.carry > 0 && <Line label={`Saldo a ${totals.carry} cuota${totals.carry === 1 ? '' : 's'} adicional${totals.carry === 1 ? '' : 'es'}`} value={money(fromCents(totals.carryAmount))} />}
        </dl>
      </Modal>

      {progress && (
        <RegisterProgress done={progress.done} what="pagos" slowNote="Sigue en proceso; con muchas cuotas puede tardar." customer={`${progress.count} ${progress.count === 1 ? 'cuota' : 'cuotas'}`} details={progress.details}
          saving="Registrando los pagos y actualizando los saldos" opening="Preparando el resumen…" />
      )}

      <Modal title="Pagos procesados" open={result !== null} onClose={() => setResult(null)}
        footer={<>
          <Button type="button" variant="secondary" onClick={() => setResult(null)}>Cerrar</Button>
          <Button type="button" onClick={() => navigate(`${cfg.path}/reporte`)}><FileText size={16} /> Ver reporte final</Button>
        </>}>
        {result && (
          <div className="text-sm">
            <p className="mb-4 flex items-center gap-2 font-medium text-brand-700"><CheckCircle2 size={18} /> {result.summary[0].value === 1 ? '1 cuota procesada' : `${result.summary[0].value} cuotas procesadas`}.</p>
            <dl className="space-y-1.5">
              {result.kpis.map((k) => <Line key={k.label} label={`${k.label} (${k.hint})`} value={money(k.value)} strong={k.label === 'Cobrado'} />)}
            </dl>
            <ul className="mt-3 space-y-1 text-slate-600">
              {result.sections.filter((s) => s.rows.length && !['all', 'full'].includes(s.key)).map((s) => (
                <li key={s.key}>· {s.title}: <b>{s.rows.length}</b></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate-500">El reporte final se puede imprimir, guardar en PDF o descargar en Excel. Queda en «Último reporte» mientras no cierres esta pestaña ni tu sesión: si lo necesitas después, descárgalo.</p>
          </div>
        )}
      </Modal>
    </form>
  )
}

const Row = memo(function Row({ row: r, edit: e, onChange, showDiscount }: {
  row: PendingInstallment
  edit: Edit
  onChange: (r: PendingInstallment, patch: Partial<Edit>) => void
  showDiscount: boolean
}) {
  const problem = e.selected ? rowProblem(r, e) : null
  const left = cents(r.pending) - cents(e.pay) - cents(e.disc)
  const set = (patch: Partial<Edit>) => onChange(r, { ...patch, selected: true })
  return (
    <tr className={`border-t border-slate-100 ${e.selected ? 'bg-brand-50/40' : 'hover:bg-slate-50'}`}>
      <td className="rt-check px-3 py-1.5">
        <input type="checkbox" className="accent-brand-600 max-sm:size-5" checked={e.selected} aria-label={`Elegir cuota de ${r.customer}`}
          onChange={(ev) => onChange(r, { selected: ev.target.checked })} />
      </td>
      <td className="rt-title min-w-56 px-3 py-1.5">
        <div className="font-medium text-slate-800">{r.customer}</div>
        <div className="text-xs text-slate-500">
          DNI {r.dni ?? '—'}{r.codmod ? ` · Cód. ${r.codmod}` : ''} · {r.agreement ?? '—'}
          {Number(r.previous_debt) > 0 && <span className="ml-1.5 rounded bg-amber-50 px-1 text-amber-700" title="Saldo vencido de meses anteriores">debe {money(r.previous_debt)}</span>}
        </div>
      </td>
      <td className="px-3 py-1.5 whitespace-nowrap">
        <Link to={r.kind === 'loan' ? `/prestamos?ver=${r.credit_id}` : `/creditos?ver=${r.credit_id}`} target="_blank"
          className="inline-flex items-center gap-1 font-mono text-xs text-brand-700 hover:underline">
          {r.contract} <ExternalLink size={11} />
        </Link>
        <div className="text-xs text-slate-500">Cuota {r.num}{r.num_installments ? `/${r.num_installments}` : ''}{r.additional ? ' · adicional' : ''}</div>
      </td>
      <td className="px-3 py-1.5 text-xs whitespace-nowrap">{fmtDate(r.date)}</td>
      <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">
        {money(r.pending)}
        {r.pending !== r.amount && <div className="text-[0.6875rem] text-slate-400">de {money(r.amount)}</div>}
      </td>
      <td className="px-3 py-1.5 text-right">
        <Input type="number" step="0.01" min="0" className={`ml-auto w-28 text-right tabular-nums ${problem ? '!border-red-400' : ''}`}
          value={e.pay} onChange={(ev) => set({ pay: ev.target.value })} aria-label="Monto cobrado" title={problem ?? undefined} />
        {e.selected && left > 0 && !problem && (
          <div className={`mt-0.5 text-[0.6875rem] ${e.close ? 'text-amber-700' : 'text-slate-500'}`}>
            {e.close ? `${money(fromCents(left))} a adicional` : `queda ${money(fromCents(left))}`}
          </div>
        )}
        {problem && <div className="mt-0.5 text-[0.6875rem] text-red-600">{problem}</div>}
      </td>
      {showDiscount && (
        <td className="px-3 py-1.5 text-right">
          {r.kind === 'loan' ? <span className="text-xs text-slate-400" title="Los préstamos personales no tienen descuento">—</span> : (
            <Input type="number" step="0.01" min="0" className="ml-auto w-24 text-right tabular-nums" value={e.disc}
              onChange={(ev) => set({ disc: ev.target.value })} aria-label="Descuento" />
          )}
        </td>
      )}
      <td className="px-3 py-1.5">
        <Input type="date" className="w-38" value={e.date} onChange={(ev) => set({ date: ev.target.value })} aria-label="Fecha de pago" />
      </td>
      {showDiscount && (
        <td className="px-3 py-1.5">
          <Input className="w-44" value={e.note} maxLength={500} onChange={(ev) => set({ note: ev.target.value })} aria-label="Nota" />
        </td>
      )}
      <td className="px-3 py-1.5 text-center">
        <input type="checkbox" className="accent-brand-600 max-sm:size-5" checked={e.close} aria-label="Cerrar cuota"
          onChange={(ev) => set({ close: ev.target.checked })} />
      </td>
    </tr>
  )
})

function Stat({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-surface px-4 py-3 shadow-card">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold sm:text-xl tabular-nums ${strong ? 'text-brand-700' : 'text-slate-900'}`}><CountUp text={value} /></div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  )
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>
      <dt>{label}</dt><dd className="tabular-nums">{value}</dd>
    </div>
  )
}
