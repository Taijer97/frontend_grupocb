import { useQuery } from '@tanstack/react-query'
import { Ban, Coins, FileText, Plus, Search, Send, Tags } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import RegisterProgress from '../components/RegisterProgress'
import { Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Pager, Select, SkeletonRows, useDebounced } from '../components/ui'
import { useLeaveTab } from '../lib/tabs'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useStores } from '../lib/catalog'
import {
  monthBounds, monthRange, PAY_METHODS, useExpenseCategories, useExpensesChanged, usePettyCash, VOUCHER_TYPES, voucherText,
  type Expense, type ExpenseList, type PayMethod, type VoucherType,
} from '../lib/expenses'
import { fmtDate, fmtDateTime, money, MONTHS } from '../lib/format'
import { UI, useCan } from '../lib/permissions'
import { useStamped } from '../lib/registerProgress'
import type { ApiResponse } from '../lib/types'

/*
 * Gastos › Gastos de oficina: lo que gasta cada sede (útiles, servicios, limpieza, movilidad…).
 * Cada usuario ve y registra los de su tienda; el administrador ve todas. Un gasto no se borra: se anula con motivo.
 */

const TAKE = 50

export default function Expenses({ startNew = false }: { startNew?: boolean }) {
  const can = useCan()
  const leave = useLeaveTab()
  const [sp, setSp] = useSearchParams()
  const stores = useStores()
  const cats = useExpenseCategories()
  // Siempre un mes completo; sin elegir nada, el actual
  const [thisYear, thisMonth] = monthRange().from.split('-').map(Number)
  const year = Number(sp.get('anio')) || thisYear
  const month = Number(sp.get('mes')) || thisMonth
  const { from, to } = monthBounds(year, month)
  const period = `${MONTHS[month - 1]} ${year}`
  const store = sp.get('tienda') ?? ''
  const cat = sp.get('categoria') ?? ''
  const mode = sp.get('forma') ?? ''
  const voided = sp.get('anulados') === '1'
  const [text, setText] = useState(sp.get('q') ?? '')
  const q = useDebounced(text, 350)
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Expense | 'new' | null>(startNew ? 'new' : null)
  const [voiding, setVoiding] = useState<Expense | null>(null)

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    if (v) n.set(k, v)
    else n.delete(k)
    setSp(n, { replace: true })
    setPage(1)
  }
  // Solo al cambiar la búsqueda: volver a esta pestaña no debe regresar a la primera página
  const [lastQ, setLastQ] = useState(q)
  if (q !== lastQ) { setLastQ(q); setPage(1) }

  const params = { date_from: from, date_to: to, store_id: store, category_id: cat, mode, q, voided: voided ? 'true' : 'false', page, take: TAKE }
  const list = useQuery({
    queryKey: ['expenses', params],
    queryFn: () => api<ExpenseList>('/expenses', { query: params }),
    placeholderData: (prev) => prev,
  })
  const rows = list.data?.data ?? []
  // El reporte se abre con el mes y los filtros elegidos aquí (no usa la búsqueda ni los anulados)
  const report = new URLSearchParams({ mes: String(month), anio: String(year), tienda: store, categoria: cat, forma: mode })

  return (
    <>
      <PageHeader title="Gastos de oficina" subtitle="Lo que gasta cada sede: útiles, servicios, limpieza, movilidad y otros. Un gasto no se borra: se anula con su motivo."
        actions={<>
          {can([UI.gastos], 'edit') && <Link to="/gastos/categorias"><Button variant="secondary"><Tags size={15} /> <span className="max-sm:hidden">Categorías</span></Button></Link>}
          <span data-tour="gasto-rendir" className="flex gap-2">
            <Link to="/gastos/caja-chica" aria-label="Caja chica"><Button variant="secondary"><Coins size={15} /> <span className="max-sm:hidden">Caja chica</span></Button></Link>
            <Link to="/gastos/rendiciones" aria-label="Rendiciones"><Button variant="secondary"><Send size={15} /> <span className="max-sm:hidden">Rendiciones</span></Button></Link>
          </span>
          {can([UI.gastos], 'add') && <Button data-tour="gasto-nuevo" onClick={() => setEditing('new')}><Plus size={15} /> Registrar gasto</Button>}
        </>} />

      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <Field label="Mes" className="sm:w-36">
          <Select value={month} onChange={(e) => set('mes', e.target.value)}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Año" className="sm:w-28">
          <Select value={year} onChange={(e) => set('anio', e.target.value)}>
            {Array.from({ length: 5 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </Field>
        {(stores.data?.length ?? 0) > 1 && (
          <Field label="Sede" className="sm:w-56">
            <Select value={store} onChange={(e) => set('tienda', e.target.value)}>
              <option value="">Todas las sedes</option>
              {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Categoría" className="sm:w-56">
          <Select value={cat} onChange={(e) => set('categoria', e.target.value)}>
            <option value="">Todas</option>
            {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}{c.active ? '' : ' (inactiva)'}</option>)}
          </Select>
        </Field>
        <Field label="Forma" className="max-sm:col-span-2 sm:w-40">
          <Select value={mode} onChange={(e) => set('forma', e.target.value)}>
            <option value="">Todas</option><option value="REEMBOLSO">Por reembolso</option><option value="CAJA">Caja chica</option>
          </Select>
        </Field>
        <Field label="Buscar" className="col-span-2 sm:w-64">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Descripción, proveedor, comprobante…" className="pl-8" />
          </div>
        </Field>
        <label className="col-span-2 flex h-10 items-center gap-2 text-sm text-slate-600 sm:h-9">
          <input type="checkbox" checked={voided} onChange={(e) => set('anulados', e.target.checked ? '1' : '')} /> Ver anulados
        </label>
      </div>

      <ErrorBox error={list.error} />
      <div data-tour="gasto-total" className="mb-3 flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-xl border border-slate-200 bg-surface px-4 py-3 shadow-card">
        <div><span className="text-xs text-slate-500">{voided ? 'Anulados' : 'Total gastado'} · {period}</span>
          <div className={`text-xl font-semibold tabular-nums ${voided ? 'text-slate-400 line-through' : ''}`}>{money(voided ? rows.reduce((s, r) => s + Number(r.amount), 0) : list.data?.amount)}</div></div>
        <div className="text-sm text-slate-500">{(list.data?.total ?? 0).toLocaleString('es-PE')} {list.data?.total === 1 ? 'gasto' : 'gastos'}</div>
        <Link to={`/gastos/reporte?${report}`} className="ml-auto self-center max-sm:w-full"><Button variant="secondary" className="max-sm:w-full"><FileText size={15} /> Ver reporte</Button></Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Descripción</th><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Sede</th>
              <th className="px-3 py-2">Categoría</th><th className="px-3 py-2">Comprobante</th><th className="px-3 py-2">Pagado a</th>
              <th className="px-3 py-2 text-right">Monto</th>
            </tr>
          </thead>
          <tbody>
            {list.isPending ? <SkeletonRows cols={7} /> : rows.length === 0 ? (
              <EmptyRow cols={7} action={can([UI.gastos], 'add') && !voided ? <Button variant="secondary" onClick={() => setEditing('new')}><Plus size={15} /> Registrar gasto</Button> : undefined}>
                {voided ? `No hay gastos anulados en ${period}.` : `No hay gastos en ${period}.`}
              </EmptyRow>
            ) : rows.map((r) => (
              <tr key={r.id} onClick={() => setEditing(r)} className={`cursor-pointer border-t border-slate-100 hover:bg-slate-50 ${r.voided ? 'text-slate-400' : ''}`}>
                <td className="px-3 py-2 font-medium max-sm:col-span-2">{r.description}{r.voided && <span className="ml-2 rounded bg-rose-50 px-1.5 text-[0.6875rem] font-medium text-rose-700">Anulado</span>}{r.mode === 'CAJA' && <span className="ml-2 rounded bg-brand-50 px-1.5 text-[0.6875rem] font-medium whitespace-nowrap text-brand-700">Caja chica</span>}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{fmtDate(r.date)}</td>
                <td className="px-3 py-2">{r.store_name}</td>
                <td className="px-3 py-2">{r.category}</td>
                <td className="px-3 py-2 whitespace-nowrap">{voucherText(r)}</td>
                <td className="px-3 py-2">{r.payee ?? '—'}</td>
                <td className={`px-3 py-2 text-right font-semibold whitespace-nowrap tabular-nums ${r.voided ? 'line-through' : ''}`}>{money(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(list.data?.total ?? 0) > TAKE && <Pager page={page} total={list.data!.total} pageSize={TAKE} onPage={setPage} noun={['gasto', 'gastos']} />}
      </div>

      {editing && (
        <ExpenseForm expense={editing === 'new' ? null : editing}
          onClose={() => { setEditing(null); if (startNew) leave('/gastos') }}
          onVoid={(e) => { setEditing(null); setVoiding(e) }} />
      )}
      {voiding && <VoidDialog expense={voiding} onClose={() => setVoiding(null)} />}
    </>
  )
}

interface FormState {
  store_id: string; category_id: string; date: string; description: string; amount: string
  voucher_type: VoucherType; voucher_number: string; payee: string; payee_doc: string; payment_method: PayMethod; note: string
}

function ExpenseForm({ expense, onClose, onVoid }: { expense: Expense | null; onClose: () => void; onVoid: (e: Expense) => void }) {
  const changed = useExpensesChanged()
  const can = useCan()
  const { user } = useAuth()
  const stores = useStores()
  const cats = useExpenseCategories()
  const scope = useQuery({
    queryKey: ['auth-store', user?.id],
    queryFn: () => api<{ data: { active: number | null } }>('/auth/store').then((r) => r.data),
    staleTime: Infinity,
  })
  const locked = !!expense && expense.mode === 'CAJA' && expense.move_id !== null // ya está en una reposición o cierre
  const readOnly = !!expense && (expense.voided || locked || !can([UI.gastos], 'edit'))
  const [f, setF] = useState<FormState>(() => expense ? {
    store_id: String(expense.store_id), category_id: String(expense.category_id), date: expense.date, description: expense.description,
    amount: expense.amount, voucher_type: expense.voucher_type, voucher_number: expense.voucher_number ?? '', payee: expense.payee ?? '',
    payee_doc: expense.payee_doc ?? '', payment_method: expense.payment_method, note: expense.note ?? '',
  } : {
    store_id: '', category_id: '', date: monthRange().to, description: '', amount: '', voucher_type: 'BOLETA',
    voucher_number: '', payee: '', payee_doc: '', payment_method: 'EFECTIVO', note: '',
  })
  const upd = (p: Partial<FormState>) => setF((s) => ({ ...s, ...p }))

  // sede por defecto: la tienda con la que trabaja; si ve todas y tiene una sola, esa
  useEffect(() => {
    if (expense || f.store_id) return
    const active = scope.data?.active
    if (active) upd({ store_id: String(active) })
    else if (stores.data?.length === 1) upd({ store_id: String(stores.data[0].id) })
  }, [expense, f.store_id, scope.data, stores.data])

  // Al guardar se ve la animación en lugar del formulario (que conserva lo escrito por si hay un error)
  const save = useStamped(() => {
    const body = {
      ...f, store_id: Number(f.store_id), category_id: Number(f.category_id), amount: f.amount,
      voucher_number: f.voucher_type === 'SIN' ? null : f.voucher_number || null,
      payee: f.payee || null, payee_doc: f.payee_doc || null, note: f.note || null,
    }
    return api<ApiResponse<Expense>>(expense ? `/expenses/${expense.id}` : '/expenses', { method: expense ? 'PUT' : 'POST', body })
  }, changed, onClose)

  // De dónde sale el dinero: lo decide la forma de trabajo de la sede (el gasto ya registrado conserva la suya)
  const boxes = usePettyCash()
  const box = boxes.data?.data.find((b) => String(b.store_id) === f.store_id)
  const sameStore = !!expense && String(expense.store_id) === f.store_id
  const fromBox = sameStore ? expense.mode === 'CAJA' : box?.mode === 'CAJA' && f.date >= (box.opened_on ?? '')
  const left = box ? Number(box.balance) + (sameStore && expense.mode === 'CAJA' ? Number(expense.amount) : 0) : 0

  const problems = [
    !f.store_id && 'Elige la sede',
    !f.category_id && 'Elige la categoría',
    !f.date && 'Indica la fecha',
    f.date > monthRange().to && 'La fecha no puede ser futura',
    !f.description.trim() && 'Escribe en qué se gastó',
    !(Number(f.amount) > 0) && 'Indica el monto',
    fromBox && !readOnly && !!box && Number(f.amount) > left + 0.001 && `En la caja quedan ${money(left)}: no alcanza para este gasto`,
    f.payee_doc && !/^(\d{8}|\d{11})$/.test(f.payee_doc) && 'El RUC tiene 11 dígitos y el DNI 8',
  ].filter(Boolean) as string[]

  if (save.showing) {
    return (
      <RegisterProgress done={save.done} what={expense ? 'editar gasto' : 'gasto'} customer={f.description.trim()}
        details={[money(f.amount), cats.data?.find((c) => String(c.id) === f.category_id)?.name, stores.data?.find((s) => String(s.id) === f.store_id)?.name].filter(Boolean) as string[]}
        saving={expense ? 'Actualizando el gasto y los totales del mes' : 'Guardando el gasto y su comprobante'} opening="Volviendo a Gastos de oficina…" />
    )
  }

  return (
    <Modal open wide title={expense ? (expense.voided ? 'Gasto anulado' : readOnly ? 'Gasto' : 'Editar gasto') : 'Registrar gasto'} onClose={onClose}
      footer={<>
        {expense && !expense.voided && !locked && can([UI.gastos], 'delete') && (
          <Button variant="secondary" className="mr-auto !text-red-600" onClick={() => onVoid(expense)}><Ban size={15} /> Anular</Button>
        )}
        <Button variant="secondary" onClick={onClose}>{readOnly ? 'Cerrar' : 'Cancelar'}</Button>
        {!readOnly && (
          <Button disabled={problems.length > 0} title={problems.join('\n')} onClick={save.run}>
            {expense ? 'Guardar cambios' : 'Registrar gasto'}
          </Button>
        )}
      </>}>
      <ErrorBox error={save.error} />
      {expense?.voided && (
        <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
          Anulado por {expense.void_by ?? '—'} el {fmtDateTime(expense.void_time)}: «{expense.void_reason}»
        </p>
      )}
      {f.store_id && (box || expense) && !expense?.voided && (
        <p className={`mb-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${fromBox ? 'bg-brand-50 text-brand-800' : 'bg-slate-50 text-slate-600 dark:bg-slate-500/10'}`}>
          {fromBox ? <Coins size={16} className="mt-0.5 shrink-0" /> : <Send size={16} className="mt-0.5 shrink-0" />}
          <span>
            {locked ? <><b>Caja chica</b> · ya está incluido en una reposición o cierre de caja, por eso no se puede cambiar.</>
              : fromBox ? <><b>Sale de la caja chica</b>{!readOnly && <> · quedan {money(left)}</>}</>
              : box?.mode === 'CAJA' && !sameStore ? <><b>Por reembolso</b> · es anterior a la apertura de la caja ({fmtDate(box.opened_on ?? '')}); va a la rendición del mes.</>
              : <><b>Por reembolso</b> · va a la rendición del mes.</>}
          </span>
        </p>
      )}
      <fieldset disabled={readOnly} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Sede *">
          <Select value={f.store_id} onChange={(e) => upd({ store_id: e.target.value })}>
            <option value="">— Elegir —</option>
            {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            {expense && !stores.data?.some((s) => s.id === expense.store_id) && <option value={expense.store_id}>{expense.store_name}</option>}
          </Select>
        </Field>
        <Field label="Fecha *"><Input type="date" value={f.date} max={monthRange().to} onChange={(e) => upd({ date: e.target.value })} /></Field>
        <Field label="Categoría *">
          <Select value={f.category_id} onChange={(e) => upd({ category_id: e.target.value })}>
            <option value="">— Elegir —</option>
            {cats.data?.filter((c) => c.active || String(c.id) === f.category_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Monto (S/) *"><Input type="number" inputMode="decimal" step="0.01" min="0.01" value={f.amount} onChange={(e) => upd({ amount: e.target.value })} placeholder="0.00" className="tabular-nums" /></Field>
        <Field label="Descripción *" className="sm:col-span-2">
          <Input value={f.description} maxLength={255} onChange={(e) => upd({ description: e.target.value })} placeholder="Ej.: papel bond A4, recibo de luz de noviembre…" />
        </Field>
        <Field label="Comprobante">
          <Select value={f.voucher_type} onChange={(e) => upd({ voucher_type: e.target.value as VoucherType })}>
            {VOUCHER_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="N.º de comprobante">
          <Input value={f.voucher_type === 'SIN' ? '' : f.voucher_number} disabled={f.voucher_type === 'SIN'} maxLength={32}
            onChange={(e) => upd({ voucher_number: e.target.value.toUpperCase() })} placeholder="Ej.: B001-000123" />
        </Field>
        <Field label="Pagado a"><Input value={f.payee} maxLength={128} onChange={(e) => upd({ payee: e.target.value })} placeholder="Proveedor o persona" /></Field>
        <Field label="RUC / DNI">
          <Input value={f.payee_doc} inputMode="numeric" maxLength={11} onChange={(e) => upd({ payee_doc: e.target.value.replace(/\D/g, '') })} placeholder="Opcional" />
        </Field>
        <Field label="Forma de pago">
          <Select value={f.payment_method} onChange={(e) => upd({ payment_method: e.target.value as PayMethod })}>
            {PAY_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Nota"><Input value={f.note} maxLength={255} onChange={(e) => upd({ note: e.target.value })} placeholder="Opcional" /></Field>
      </fieldset>
      {!readOnly && problems.length > 0 && (f.description || f.amount) && <p className="mt-3 text-xs text-amber-700">{problems[0]}</p>}
      {expense && (
        <p className="mt-4 text-xs text-slate-500">
          Registrado por {expense.add_by ?? '—'} el {fmtDateTime(expense.add_time)}
          {expense.upd_time && <> · editado por {expense.upd_by ?? '—'} el {fmtDateTime(expense.upd_time)}</>}
        </p>
      )}
    </Modal>
  )
}

function VoidDialog({ expense, onClose }: { expense: Expense; onClose: () => void }) {
  const changed = useExpensesChanged()
  const [reason, setReason] = useState('')
  const voidIt = useStamped(() => api(`/expenses/${expense.id}/void`, { method: 'POST', body: { reason: reason.trim() } }), changed, onClose)
  if (voidIt.showing) {
    return <RegisterProgress done={voidIt.done} what="anular gasto" customer={expense.description}
      details={[money(expense.amount), fmtDate(expense.date), expense.store_name].filter((x) => x != null)}
      saving="Retirando el gasto de los totales y el reporte" opening="Queda en el historial como anulado" />
  }
  return (
    <Modal open title="Anular gasto" onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button className="!bg-red-600 hover:!bg-red-700" disabled={reason.trim().length < 3} onClick={voidIt.run}>
          Anular gasto
        </Button>
      </>}>
      <ErrorBox error={voidIt.error} />
      <p className="mb-3 text-sm">
        <b>{expense.description}</b> · {money(expense.amount)} · {fmtDate(expense.date)} · {expense.store_name}
      </p>
      <p className="mb-3 text-sm text-slate-600">El gasto queda en el historial como anulado y deja de sumar en los totales y el reporte.</p>
      <Field label="Motivo *"><Input value={reason} maxLength={255} autoFocus onChange={(e) => setReason(e.target.value)} placeholder="Ej.: registrado dos veces" /></Field>
    </Modal>
  )
}
