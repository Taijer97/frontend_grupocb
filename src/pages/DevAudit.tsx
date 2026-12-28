import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowRight, DatabaseZap, Download, Search } from 'lucide-react'
import { useState } from 'react'
import { GridFooter } from '../components/DataGrid'
import { Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Select, SkeletonRows, useDebounced } from '../components/ui'
import { api } from '../lib/api'
import { fieldLabel, showValue, tableLabel } from '../lib/audit'
import { downloadFile } from '../lib/download'
import { fmtDateTime, isoDate } from '../lib/format'
import { toast } from '../lib/toast'

interface Row {
  id: number; at: string; employee_id: number | null; user_name: string | null; kind: string; module: string; title: string
  status: number; entity_id: number | null; ip: string | null; device: string | null
}
interface Change { table: string; id: number | null; op: 'add' | 'edit' | 'delete'; fields: Record<string, [unknown, unknown]> }
interface Detail extends Row { method: string; path: string; rows: Change[]; more: Record<string, number> }
interface List { data: Row[]; total: number; ready: boolean; since: string | null; counts: Record<string, number> }
interface Options { users: { id: number; name: string }[]; modules: string[]; kinds: Record<string, string> }

const TONE: Record<string, string> = {
  add: 'bg-brand-50 text-brand-700', login: 'bg-slate-100 text-slate-700', edit: 'bg-sky-50 text-sky-700', download: 'bg-slate-100 text-slate-700',
  delete: 'bg-red-50 text-red-700', login_failed: 'bg-amber-50 text-amber-700', denied: 'bg-amber-50 text-amber-700', error: 'bg-red-50 text-red-700',
}
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d) }
const PERIODS: [string, string][] = [['0', 'Hoy'], ['6', 'Últimos 7 días'], ['29', 'Últimos 30 días'], ['day', 'Un día…'], ['all', 'Todo']]

/** Desarrollador › Auditoría: quién hizo qué, cuándo y desde dónde. Solo consulta: los registros no se editan ni se borran. */
export default function DevAudit() {
  const [period, setPeriod] = useState('6')
  const [day, setDay] = useState(() => isoDate())
  const [user, setUser] = useState('')
  const [module, setModule] = useState('')
  const [kind, setKind] = useState('')
  const [text, setText] = useState('')
  const [page, setPage] = useState(1)
  const [take, setTake] = useState(50)
  const [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const q = useDebounced(text)
  const pick = (set: (v: string) => void) => (v: string) => { set(v); setPage(1) }

  const filters = {
    date_from: period === 'all' ? '' : period === 'day' ? day : daysAgo(Number(period)), date_to: period === 'day' ? day : '',
    employee_id: user, module, kind, q,
  }
  const list = useQuery({
    queryKey: ['audit', filters, page, take],
    queryFn: () => api<List>('/dev/audit', { query: { ...filters, skip: (page - 1) * take, take } }),
    placeholderData: keepPreviousData, staleTime: 0,
  })
  const options = useQuery({ queryKey: ['audit-options'], queryFn: () => api<{ data: Options }>('/dev/audit/options').then((r) => r.data) })
  const kinds = options.data?.kinds ?? {}
  const counts = list.data?.counts ?? {}

  const download = async () => {
    setBusy(true)
    try { await downloadFile('/dev/audit/export.xlsx', filters) } catch (e) { toast.error('No se pudo descargar', (e as Error).message) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Auditoría" subtitle={list.data?.since ? `Quién hizo qué, cuándo y desde dónde. Hay registros desde el ${fmtDateTime(list.data.since)}.` : 'Quién hizo qué, cuándo y desde dónde'}
        actions={<Button variant="secondary" disabled={busy || !list.data?.total} onClick={download}><Download size={15} /> {busy ? 'Preparando…' : 'Excel'}</Button>} />
      <ErrorBox error={list.error ?? options.error} />
      {list.data && !list.data.ready && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <DatabaseZap size={18} className="mt-0.5 shrink-0" />
          <div><b>Falta crear la tabla de la auditoría.</b> Ejecuta el archivo <code>backend/sql/2026-12-23_auditoria.sql</code> en MySQL con la cuenta de administrador. Se empezará a registrar un minuto después, sin reiniciar.</div>
        </div>
      )}

      <div className="mb-3 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-surface p-4 shadow-card md:grid-cols-3 xl:grid-cols-6">
        <Field label="Periodo">
          <Select value={period} onChange={(e) => pick(setPeriod)(e.target.value)}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </Field>
        {period === 'day' && <Field label="Día"><Input type="date" value={day} max={isoDate()} onChange={(e) => e.target.value && pick(setDay)(e.target.value)} /></Field>}
        <Field label="Usuario">
          <Select value={user} onChange={(e) => pick(setUser)(e.target.value)}>
            <option value="">Todos</option>{options.data?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </Field>
        <Field label="Apartado">
          <Select value={module} onChange={(e) => pick(setModule)(e.target.value)}>
            <option value="">Todos</option>{options.data?.modules.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Buscar" className="col-span-2">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
            <Input className="pl-8" value={text} maxLength={80} placeholder="Persona, dato cambiado o n.º de registro" onChange={(e) => pick(setText)(e.target.value)} />
          </div>
        </Field>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Tipo de actividad">
        {['', ...Object.keys(kinds)].map((k) => {
          const n = k ? counts[k] ?? 0 : Object.values(counts).reduce((a, b) => a + b, 0)
          return (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => pick(setKind)(k)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${kind === k ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-surface text-slate-600 hover:bg-slate-50'}`}>
              {k ? kinds[k] : 'Todo'} <span className="tabular-nums opacity-70">{n.toLocaleString('es-PE')}</span>
            </button>
          )
        })}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Usuario</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Qué hizo</th><th className="px-3 py-2">Apartado</th><th className="px-3 py-2">Desde</th></tr>
          </thead>
          <tbody className={list.isPlaceholderData ? 'opacity-60' : ''}>
            {list.isLoading && <SkeletonRows cols={6} />}
            {list.data?.data.map((r) => (
              <tr key={r.id} onClick={() => setOpen(r.id)} className="cursor-pointer border-t border-slate-100 align-top hover:bg-slate-50">
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{fmtDateTime(r.at)}</td>
                <td className="px-3 py-2">{r.user_name ?? '—'}</td>
                <td className="px-3 py-2"><Kind kind={r.kind} label={kinds[r.kind]} /></td>
                <td className="px-3 py-2">
                  <button type="button" className="text-left font-medium text-slate-800 hover:text-brand-700 hover:underline">{r.title}</button>
                  {r.entity_id !== null && <span className="ml-1.5 text-xs text-slate-500">n.º {r.entity_id}</span>}
                </td>
                <td className="px-3 py-2">{r.module}</td>
                <td className="px-3 py-2 whitespace-nowrap"><div>{r.device ?? '—'}</div><div className="text-xs text-slate-500">{r.ip}</div></td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={6}>{list.data.ready ? 'No hay actividad con esos filtros.' : 'Todavía no se registra la actividad.'}</EmptyRow>}
          </tbody>
        </table>
        <GridFooter page={page} take={take} total={list.data?.total ?? 0} onPage={setPage} onTake={(n) => { setTake(n); setPage(1) }} />
      </div>
      {open !== null && <DetailModal id={open} kinds={kinds} onClose={() => setOpen(null)} />}
    </>
  )
}

const Kind = ({ kind, label }: { kind: string; label?: string }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONE[kind] ?? 'bg-slate-100 text-slate-700'}`}>{label ?? kind}</span>
)
const OP = { add: 'Nuevo', edit: 'Cambió', delete: 'Se borró' }

function DetailModal({ id, kinds, onClose }: { id: number; kinds: Record<string, string>; onClose: () => void }) {
  const q = useQuery({ queryKey: ['audit-detail', id], queryFn: () => api<Detail>(`/dev/audit/${id}`), staleTime: Infinity })
  const d = q.data
  const more = Object.entries(d?.more ?? {})
  return (
    <Modal title={d?.title ?? 'Detalle'} open wide onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Cerrar</Button>}>
      <ErrorBox error={q.error} />
      {!d && !q.error && <div className="h-32 animate-pulse rounded bg-slate-100" />}
      {d && (
        <div className="space-y-4 text-sm">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {([['Usuario', d.user_name ?? '—'], ['Fecha', fmtDateTime(d.at)], ['Tipo', <Kind key="k" kind={d.kind} label={kinds[d.kind]} />], ['Apartado', d.module],
              ['Desde', `${d.device ?? '—'}${d.ip ? ` (${d.ip})` : ''}`], ['Pedido técnico', <span key="p" className="break-all">{d.method} {d.path} → {d.status}</span>]] as const).map(([k, v]) => (
              <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="text-slate-900">{v}</dd></div>
            ))}
          </dl>
          {d.rows.length === 0 && <p className="rounded-lg bg-slate-50 p-3 text-slate-500">Esta actividad no tiene datos cambiados para mostrar.</p>}
          {d.rows.map((r, i) => (
            <section key={i} className="overflow-hidden rounded-lg border border-slate-200">
              <h3 className="border-b border-slate-200 bg-slate-50 px-3 py-2 font-medium">{OP[r.op]}: {tableLabel(r.table)}{r.id ? ` n.º ${r.id}` : ''}</h3>
              <ul className="divide-y divide-slate-100">
                {Object.entries(r.fields).map(([f, [before, after]]) => (
                  <li key={f} className="grid grid-cols-1 gap-x-3 px-3 py-1.5 sm:grid-cols-[11rem_1fr]">
                    <span className="text-slate-500">{fieldLabel(f)}</span>
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5 break-words">
                      {r.op === 'edit' ? <><span className="min-w-0 break-words text-slate-500 line-through">{showValue(before, f)}</span><ArrowRight size={13} className="shrink-0 text-slate-400" /><b className="min-w-0 font-medium break-words">{showValue(after, f)}</b></>
                        : <span className="min-w-0 break-words">{showValue(r.op === 'add' ? after : before, f)}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {more.length > 0 && <p className="text-slate-500">Y además: {more.map(([t, n]) => `${n} de ${tableLabel(t)}`).join(', ')}.</p>}
        </div>
      )}
    </Modal>
  )
}
