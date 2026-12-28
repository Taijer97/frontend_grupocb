import { AlertTriangle, FileCheck2, ListChecks } from 'lucide-react'
import { useState } from 'react'
import { MONTHS, fmtDate, money } from '../lib/format'
import type { UgelImport, UgelLineStatus } from '../lib/types'
import { Button, Modal } from './ui'

const STATUS: Record<UgelLineStatus, { label: string; hint: string; tone: string }> = {
  ok: { label: 'Aplicado', hint: 'Lo descontado cubre lo que debía hasta el mes', tone: 'bg-brand-50 text-brand-700 ring-brand-600/20' },
  partial_debt: { label: 'Descontaron menos', hint: 'Queda saldo de cuotas del mes: con «Cerrar» pasa a una cuota adicional', tone: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
  excess: { label: 'Descontaron de más', hint: 'Sobra dinero después de cubrir sus cuotas vencidas', tone: 'bg-violet-50 text-violet-700 ring-violet-600/20' },
  no_debt: { label: 'Sin deuda', hint: 'El socio no tiene cuotas por cobrar hasta el mes', tone: 'bg-sky-50 text-sky-700 ring-sky-600/20' },
  not_found: { label: 'No encontrado', hint: 'Ningún socio tiene ese código modular', tone: 'bg-red-50 text-red-700 ring-red-600/20' },
}
const ORDER: UgelLineStatus[] = ['not_found', 'excess', 'no_debt', 'partial_debt', 'ok']

export default function UgelImportPanel({ data: d }: { data: UgelImport }) {
  const [open, setOpen] = useState(false)
  const counts = Object.fromEntries(ORDER.map((s) => [s, d.lines.filter((l) => l.status === s).length])) as Record<UgelLineStatus, number>
  const countMismatch = d.declared_count !== null && d.declared_count !== d.file_count
  const issues = d.lines.length - counts.ok + d.missing.length
  return (
    <div className="mb-3 rounded-xl border border-brand-200 bg-surface p-4 shadow-card">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <FileCheck2 size={18} className="text-brand-600" /> Reporte {d.entity ?? 'UGEL'} · {MONTHS[d.month - 1]} {d.year}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {d.report_date && <>Procesado por la UGEL el {fmtDate(d.report_date)} · </>}
            {d.agreements.length ? <>Convenios: {d.agreements.join(', ')}</> : 'No se identificaron convenios de la entidad'}
          </div>
        </div>
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}><ListChecks size={15} /> Ver detalle{issues ? ` (${issues} por revisar)` : ''}</Button>
      </div>
      <div className="stat-grid grid grid-cols-1 gap-3 sm:grid-cols-4">
        <Box label="Registros del archivo" value={d.file_count.toLocaleString('es-PE')} hint={d.declared_count !== null ? `el reporte declara ${d.declared_count}` : undefined} warn={countMismatch} />
        <Box label="Descontado por la UGEL" value={money(d.file_total)} />
        <Box label="Aplicado a cuotas" value={money(d.allocated_total)} strong />
        <Box label="Sin aplicar" value={money(d.excess_total)} hint="no encontrados, sin deuda o de más" warn={Number(d.excess_total) > 0} />
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {ORDER.filter((s) => counts[s]).map((s) => (
          <span key={s} title={STATUS[s].hint} className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS[s].tone}`}>{STATUS[s].label}: {counts[s]}</span>
        ))}
        {d.missing.length > 0 && (
          <span title="Socios de estos convenios con cuotas del mes que no figuran en el archivo" className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-500/20 ring-inset">
            No figuran en el archivo: {d.missing.length}
          </span>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Lo descontado se repartió por socio entre sus cuotas de planilla vencidas hasta el mes, de la más antigua a la más nueva, y esas cuotas quedan elegidas abajo.
        Las cuotas del mes que no recibieron nada aparecen sin elegir: márcalas y usa «Pagar 0.00» para pasarlas a una cuota adicional. Revisa y pulsa «Procesar».
      </p>

      <Modal wide title={`Detalle del reporte · ${MONTHS[d.month - 1]} ${d.year}`} open={open} onClose={() => setOpen(false)}
        footer={<Button type="button" onClick={() => setOpen(false)}>Cerrar</Button>}>
        {countMismatch && (
          <p className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle size={16} /> Se leyeron {d.file_count} registros y el reporte declara {d.declared_count}: revisa que el archivo esté completo.
          </p>
        )}
        <div className="max-h-[60vh] overflow-auto rounded-lg border border-slate-200">
          <table className="rtable w-full text-sm">
            <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
              <tr><th className="px-3 py-2">Socio en el archivo</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2 text-right">Descontado</th><th className="px-3 py-2 text-right">Aplicado</th><th className="px-3 py-2 text-right">Sin aplicar</th></tr>
            </thead>
            <tbody>
              {[...d.lines].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)).map((l) => (
                <tr key={l.codmod} className="border-t border-slate-100">
                  <td className="px-3 py-1.5">
                    <div>{l.customer ?? l.name}</div>
                    <div className="text-xs text-slate-500">Cód. {l.codmod}{l.customer && l.customer !== l.name ? ` · archivo: ${l.name}` : ''}</div>
                  </td>
                  <td className="px-3 py-1.5"><span title={STATUS[l.status].hint} className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${STATUS[l.status].tone}`}>{STATUS[l.status].label}</span></td>
                  <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{money(l.amount)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">{money(l.allocated)}</td>
                  <td className={`px-3 py-1.5 text-right tabular-nums whitespace-nowrap ${Number(l.excess) > 0 ? 'font-medium text-violet-700' : 'text-slate-400'}`}>{money(l.excess)}</td>
                </tr>
              ))}
              {d.missing.length > 0 && (
                <tr className="border-t border-slate-200 bg-slate-50"><td colSpan={5} className="px-3 py-2 text-xs font-semibold text-slate-600 uppercase">
                  No figuran en el archivo ({d.missing.length}) · tienen cuotas de {MONTHS[d.month - 1].toLowerCase()} por cobrar
                </td></tr>
              )}
              {d.missing.map((m) => (
                <tr key={`m${m.customer_id}`} className="border-t border-slate-100">
                  <td className="px-3 py-1.5"><div>{m.customer}</div><div className="text-xs text-slate-500">Cód. {m.codmod ?? '—'} · {m.agreement ?? '—'}</div></td>
                  <td className="px-3 py-1.5"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-700">Sin descuento</span></td>
                  <td className="px-3 py-1.5 text-right text-slate-400">—</td>
                  <td className="px-3 py-1.5 text-right text-slate-400">—</td>
                  <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap" title="Pendiente del mes">{money(m.pending)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  )
}

function Box({ label, value, hint, strong, warn }: { label: string; value: string; hint?: string; strong?: boolean; warn?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`font-semibold tabular-nums ${strong ? 'text-brand-700' : warn ? 'text-amber-700' : 'text-slate-900'}`}>{value}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  )
}
