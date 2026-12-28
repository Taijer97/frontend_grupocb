import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Plus, Search, Trash2, X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import RegisterProgress from '../components/RegisterProgress'
import UbigeoPicker from '../components/UbigeoPicker'
import { Badge, Button, ConfirmDialog, countActive, EmptyRow, ErrorBox, Field, Input, Modal, MoreFilters, PageHeader, Pager, Select, SkeletonRows, useDebounced } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { useAgreements } from '../lib/catalog'
import { fmtDate, money } from '../lib/format'
import type { ApiList, Teacher, TeacherRow, Ubigeo, Workcenter } from '../lib/types'
import { useStamped } from '../lib/registerProgress'
import { toast } from '../lib/toast'
import { WorkcenterForm } from './Workcenters'
import { UI, useCan } from '../lib/permissions'

const PAGE_SIZE = 50
const CONDITION: Record<string, { label: string; cls: string }> = {
  A: { label: 'Activo', cls: 'bg-sky-100 text-sky-800' },
  C: { label: 'Cesante', cls: 'bg-orange-100 text-orange-800' },
  U: { label: 'Desconocida', cls: 'bg-slate-100 text-slate-600' },
}
const SEX: Record<string, string> = { M: 'Hombre', F: 'Mujer', U: 'Desconocido' }

function Condition({ code }: { code: string | null }) {
  const c = code ? CONDITION[code] : null
  return c ? <span className={`rounded px-1.5 py-0.5 text-[0.6875rem] font-semibold ${c.cls}`}>{c.label}</span> : <span className="text-slate-400">—</span>
}

export default function Teachers() {
  const can = useCan()
  const agreements = useAgreements()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [agreementId, setAgreementId] = useState('')
  const [condition, setCondition] = useState('')
  const [customers, setCustomers] = useState('')
  const [page, setPage] = useState(1)
  const workcenterId = params.get('institucion') ?? ''
  const viewing = params.get('ver')
  const list = useQuery({
    queryKey: ['teachers', { q, agreementId, condition, customers, workcenterId, page }],
    queryFn: () => api<ApiList<TeacherRow>>('/teachers', {
      query: { q, agreement_id: agreementId, condition, is_customer: customers, workcenter_id: workcenterId, page, take: PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const open = (id: string) => setParams((p) => { p.set('ver', id); return p })
  const close = () => setParams((p) => { p.delete('ver'); return p })

  return (
    <>
      <PageHeader title="Docentes" subtitle="Socios de la cooperativa: datos personales, laborales y de convenio para el descuento por planilla."
        actions={can([UI.docentes], 'add') && <Button data-tour="docente-nuevo" onClick={() => open('nuevo')}><Plus size={16} /> Nuevo docente</Button>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div data-tour="docente-buscar" className="relative w-full max-w-md">
          <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
          <Input className="pl-9" placeholder="Nombre, DNI o código modular…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
        </div>
        <MoreFilters active={countActive(agreementId, condition, customers)}>
          <Select className="w-auto" value={agreementId} onChange={(e) => { setAgreementId(e.target.value); setPage(1) }} aria-label="Convenio">
            <option value="">Todos los convenios</option>
            {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname}</option>)}
          </Select>
          <Select className="w-auto" value={condition} onChange={(e) => { setCondition(e.target.value); setPage(1) }} aria-label="Condición laboral">
            <option value="">Toda condición</option><option value="A">Activos</option><option value="C">Cesantes</option><option value="U">Desconocida</option>
          </Select>
          <Select className="w-auto" value={customers} onChange={(e) => { setCustomers(e.target.value); setPage(1) }} aria-label="Clientes">
            <option value="">Clientes y no clientes</option><option value="true">Solo clientes</option><option value="false">Sin créditos</option>
          </Select>
        </MoreFilters>
        {workcenterId && (
          <button className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700"
            onClick={() => setParams((p) => { p.delete('institucion'); return p })}>
            <Building2 size={13} /> Institución {workcenterId} <X size={13} />
          </button>
        )}
      </div>
      <ErrorBox error={list.error} />
      <div data-tour="docente-lista" className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
        <table className="rtable w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2">Apellidos y nombres</th><th className="px-3 py-2">DNI</th><th className="px-3 py-2">Cód. modular</th>
              <th className="px-3 py-2">Convenio</th><th className="px-3 py-2">Institución</th>
              <th className="px-3 py-2 text-right">Ingresos</th><th className="px-3 py-2 text-right">Desc.</th><th className="px-3 py-2 text-right">Liquidez</th>
              <th className="px-3 py-2 text-right">Créditos</th><th className="px-3 py-2">Condición</th>
            </tr>
          </thead>
          <tbody className={list.isFetching ? 'opacity-60' : ''}>
            {list.isPending && <SkeletonRows cols={10} />}
            {list.data?.data.map((t) => (
              <tr key={t.id} onClick={() => open(String(t.id))} className="cursor-pointer border-t border-slate-100 hover:bg-brand-50/60">
                <td className="px-3 py-2 font-medium">{t.fullname}</td>
                <td className="px-3 py-2 font-mono text-xs">{t.dni}</td>
                <td className="px-3 py-2 font-mono text-xs">{t.codmod ?? '—'}</td>
                <td className="px-3 py-2 text-xs text-slate-600">{t.agreement}</td>
                <td className="max-w-56 truncate px-3 py-2 text-slate-600" title={t.workcenter ?? ''}>{t.workcenter ?? '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{t.income ? money(t.income, '') : '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">{t.netincome ? money(t.netincome, '') : '—'}</td>
                <td className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${Number(t.creditlimit) < 0 ? 'text-red-600' : ''}`}>{t.creditlimit ? money(t.creditlimit, '') : '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums">{t.credits || '—'}</td>
                <td className="px-3 py-2"><Condition code={t.condition} /></td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <EmptyRow cols={10}>Sin resultados.</EmptyRow>}
          </tbody>
        </table>
        <Pager page={page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} noun={['docente', 'docentes']} />
      </div>
      {viewing && (viewing !== 'nuevo' || can([UI.docentes], 'add')) && <TeacherEditor key={viewing} id={viewing === 'nuevo' ? null : Number(viewing)} onClose={close} onCreated={(id) => open(String(id))} />}
    </>
  )
}

type Form = {
  dni: string; lastpatname: string; lastmatname: string; firstname: string; sex: string; birthday: string
  address: string; phone: string; phonemobile: string; email: string
  cw_appointment: string; ca_income: string; ca_netincome: string; ca_creditlimit: string; ca_conditioncode: string
  agreement_id: string; ca_modularcode: string; ca_appointmentcode: string; ca_codofin: string; ca_cip: string; note: string
}

const toForm = (t: Teacher | null): Form => ({
  dni: t?.dni ?? '', lastpatname: t?.lastpatname ?? '', lastmatname: t?.lastmatname ?? '', firstname: t?.firstname ?? '',
  sex: t?.sex ?? 'U', birthday: t?.birthday ?? '', address: t?.address ?? '', phone: t?.phone ?? '', phonemobile: t?.phonemobile ?? '',
  email: t?.email ?? '', cw_appointment: t?.cw_appointment ?? 'DOCENTE', ca_income: t?.ca_income ?? '', ca_netincome: t?.ca_netincome ?? '',
  ca_creditlimit: t?.ca_creditlimit ?? '', ca_conditioncode: t?.ca_conditioncode ?? 'A', agreement_id: t?.agreement_id ? String(t.agreement_id) : '',
  ca_modularcode: t?.ca_modularcode ?? '', ca_appointmentcode: t?.ca_appointmentcode ?? '', ca_codofin: t?.ca_codofin ?? '', ca_cip: t?.ca_cip ?? '',
  note: t?.note ?? '',
})

function Section({ title, color, children }: { title: string; color: string; children: ReactNode }) {
  return (
    <section className="sm:col-span-4">
      <h3 className={`mb-2 text-xs font-semibold tracking-wide uppercase ${color}`}>{title}</h3>
      <div className={`grid gap-3 border-l-2 pl-3 sm:grid-cols-4 ${color.replace('text-', 'border-')}`}>{children}</div>
    </section>
  )
}

function TeacherEditor({ id, onClose, onCreated }: { id: number | null; onClose: () => void; onCreated: (id: number) => void }) {
  const detail = useQuery({ queryKey: ['teacher', id], queryFn: () => api<Teacher>(`/teachers/${id}`), enabled: id !== null })
  if (id !== null && !detail.data) {
    return (
      <Modal wide="xl" open title="Docente" onClose={onClose}>
        <ErrorBox error={detail.error} />{detail.isPending && <p className="py-8 text-center text-sm text-slate-500">Cargando…</p>}
      </Modal>
    )
  }
  return <TeacherForm item={detail.data ?? null} onClose={onClose} onCreated={onCreated} />
}

function TeacherForm({ item, onClose, onCreated }: { item: Teacher | null; onClose: () => void; onCreated: (id: number) => void }) {
  const qc = useQueryClient()
  const agreements = useAgreements()
  const can = useCan()
  const editable = can([UI.docentes], item ? 'edit' : 'add')
  const [form, setForm] = useState<Form>(() => toForm(item))
  const [ubigeo, setUbigeo] = useState<Ubigeo | null>(item?.ubigeo ?? null)
  const [workcenter, setWorkcenter] = useState<Workcenter | null>(item?.workcenter ?? null)
  const [deleting, setDeleting] = useState(false)
  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const up = (k: keyof Form) => (e: { target: { value: string } }) => set(k, e.target.value.toUpperCase())
  const digits = (k: keyof Form) => (e: { target: { value: string } }) => set(k, e.target.value.replace(/\D/g, ''))
  const agreement = agreements.data?.find((a) => String(a.id) === form.agreement_id)
  const pnp = agreement?.collection_format === 'PNP'

  // Al guardar se ve la animación en lugar del formulario (que conserva lo escrito por si hay un error)
  const save = useStamped(() => {
    const nul = (v: string) => (v.trim() ? v.trim() : null)
    const body = {
      ...form, birthday: nul(form.birthday), address: nul(form.address), phone: nul(form.phone), phonemobile: nul(form.phonemobile),
      email: nul(form.email), cw_appointment: nul(form.cw_appointment), note: nul(form.note),
      ca_income: nul(form.ca_income), ca_netincome: nul(form.ca_netincome), ca_creditlimit: nul(form.ca_creditlimit),
      ca_conditioncode: nul(form.ca_conditioncode), agreement_id: form.agreement_id ? Number(form.agreement_id) : null,
      ca_modularcode: pnp ? null : nul(form.ca_modularcode), ca_appointmentcode: pnp ? null : nul(form.ca_appointmentcode),
      ca_codofin: pnp ? nul(form.ca_codofin) : null, ca_cip: pnp ? nul(form.ca_cip) : null,
      ubigeo_id: ubigeo?.id ?? null, workcenter_id: workcenter?.id ?? null,
    }
    return api<Teacher>(item ? `/teachers/${item.id}` : '/teachers', { method: item ? 'PUT' : 'POST', body })
  }, (t) => {
    qc.invalidateQueries({ queryKey: ['teachers'] })
    qc.setQueryData(['teacher', t.id], t)
  }, (t) => (item ? onClose() : onCreated(t.id)))
  const del = useMutation({
    mutationFn: () => api(`/teachers/${item!.id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Docente eliminado'); qc.invalidateQueries({ queryKey: ['teachers'] }); onClose() },
  })
  const err = (f: string) => (save.error instanceof ApiError ? save.error.errors?.find((e) => e.field === f)?.message : undefined)

  if (save.showing) {
    return <RegisterProgress done={save.done} what={item ? 'editar docente' : 'docente'} customer={[form.lastpatname, form.lastmatname, form.firstname].map((x) => x.trim()).filter(Boolean).join(' ')}
      details={[`DNI ${form.dni}`, agreement?.shortname, workcenter?.name].filter((x) => x != null)}
      saving="Guardando los datos del docente" opening={item ? 'Volviendo a Docentes…' : 'Abriendo la ficha del docente…'} />
  }

  return (
    <Modal wide="xl" open title={item ? item.fullname : 'Nuevo docente'} onClose={onClose}
      footer={<>
        {item && item.credits.length === 0 && can([UI.docentes], 'delete') && (
          <Button variant="secondary" className="mr-auto text-red-600" onClick={() => setDeleting(true)}><Trash2 size={15} /> Eliminar</Button>
        )}
        <Button variant="secondary" onClick={onClose}>{editable ? 'Cancelar' : 'Cerrar'}</Button>
        {editable && <Button type="submit" form="teacher-form">Guardar</Button>}
      </>}>
      <form id="teacher-form" className="grid grid-cols-1 gap-5 sm:grid-cols-4" onSubmit={(e: FormEvent) => { e.preventDefault(); if (editable) save.run() }}>
        <fieldset disabled={!editable} className="contents">
        <div className="sm:col-span-4"><ErrorBox error={save.error ?? del.error} /></div>
        <Section title="Información general" color="text-sky-600">
          <Field label="DNI *" error={err('dni')}><Input value={form.dni} onChange={digits('dni')} required minLength={8} maxLength={8} inputMode="numeric" autoFocus={!item} /></Field>
          <Field label="Apellido paterno *" error={err('lastpatname')}><Input value={form.lastpatname} onChange={up('lastpatname')} required maxLength={40} /></Field>
          <Field label="Apellido materno"><Input value={form.lastmatname} onChange={up('lastmatname')} maxLength={40} /></Field>
          <Field label="Nombres *" error={err('firstname')}><Input value={form.firstname} onChange={up('firstname')} required maxLength={35} /></Field>
          <Field label="Sexo">
            <Select value={form.sex} onChange={(e) => set('sex', e.target.value)}>
              {Object.entries(SEX).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Fecha de nacimiento"><Input type="date" value={form.birthday} onChange={(e) => set('birthday', e.target.value)} /></Field>
        </Section>
        <Section title="Contacto" color="text-emerald-600">
          <Field label="Distrito" className="sm:col-span-2"><UbigeoPicker value={ubigeo} onChange={setUbigeo} /></Field>
          <Field label="Dirección" className="sm:col-span-2"><Input value={form.address} onChange={up('address')} maxLength={256} /></Field>
          <Field label="Teléfono"><Input value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={16} /></Field>
          <Field label="Celular"><Input value={form.phonemobile} onChange={(e) => set('phonemobile', e.target.value)} maxLength={16} /></Field>
          <Field label="Correo" className="sm:col-span-2" error={err('email')}><Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} maxLength={128} /></Field>
        </Section>
        <Section title="Información laboral" color="text-red-600">
          <Field label="Institución educativa" className="sm:col-span-2">
            <WorkcenterPicker value={workcenter} agreementId={form.agreement_id ? Number(form.agreement_id) : null}
              onChange={(w) => { setWorkcenter(w); if (w?.agreement_id) set('agreement_id', String(w.agreement_id)) }} />
          </Field>
          <Field label="Cargo"><Input value={form.cw_appointment} onChange={up('cw_appointment')} maxLength={64} /></Field>
          <Field label="Condición laboral">
            <Select value={form.ca_conditioncode} onChange={(e) => set('ca_conditioncode', e.target.value)}>
              {Object.entries(CONDITION).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
          </Field>
          <Field label="Ingresos (S/)"><Input type="number" step="0.01" min="0" value={form.ca_income} onChange={(e) => set('ca_income', e.target.value)} /></Field>
          <Field label="Descuentos (S/)"><Input type="number" step="0.01" min="0" value={form.ca_netincome} onChange={(e) => set('ca_netincome', e.target.value)} /></Field>
          <Field label="Liquidez (S/)"><Input type="number" step="0.01" value={form.ca_creditlimit} onChange={(e) => set('ca_creditlimit', e.target.value)} /></Field>
        </Section>
        <Section title="Convenio" color="text-orange-600">
          <Field label="Convenio">
            <Select value={form.agreement_id} onChange={(e) => set('agreement_id', e.target.value)}>
              <option value="">Sin convenio</option>
              {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname} — {a.name}</option>)}
            </Select>
          </Field>
          {pnp ? (
            <>
              <Field label="CODOFIN" error={err('ca_codofin')}><Input value={form.ca_codofin} onChange={digits('ca_codofin')} minLength={9} maxLength={9} inputMode="numeric" /></Field>
              <Field label="CIP" error={err('ca_cip')}><Input value={form.ca_cip} onChange={digits('ca_cip')} minLength={8} maxLength={8} inputMode="numeric" /></Field>
            </>
          ) : (
            <>
              <Field label="Código modular" error={err('ca_modularcode')}><Input value={form.ca_modularcode} onChange={digits('ca_modularcode')} minLength={10} maxLength={10} inputMode="numeric" /></Field>
              <Field label="Cód. de nombramiento" error={err('ca_appointmentcode')}><Input value={form.ca_appointmentcode} onChange={digits('ca_appointmentcode')} minLength={6} maxLength={6} inputMode="numeric" /></Field>
            </>
          )}
        </Section>
        <Section title="Otros" color="text-slate-500">
          <Field label="Nota" className="sm:col-span-4">
            <textarea className="min-h-16 w-full rounded-md border border-slate-300 bg-surface px-2.5 py-1.5 text-sm" value={form.note} onChange={(e) => set('note', e.target.value)} />
          </Field>
        </Section>
        </fieldset>
      </form>
      {item && (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="mb-2 flex items-center gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Créditos</h3>
            <Badge ok={item.is_customer}>{item.is_customer ? 'Cliente' : 'Aún no es cliente'}</Badge>
          </div>
          {item.credits.length === 0 ? <p className="text-sm text-slate-500">Sin créditos.</p> : (
            <table className="rtable w-full text-sm">
              <thead className="text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                <tr><th className="py-1">Contrato</th><th className="py-1">Fecha</th><th className="py-1">Convenio</th><th className="py-1 text-right">Monto</th><th className="py-1 text-right">Saldo</th></tr>
              </thead>
              <tbody>
                {item.credits.map((c) => (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="py-1"><Link to={`/creditos?ver=${c.id}`} className="font-mono text-xs text-brand-700 hover:underline">{c.number}</Link></td>
                    <td className="py-1">{fmtDate(c.date)}</td>
                    <td className="py-1 text-xs text-slate-600">{c.agreement}</td>
                    <td className="py-1 text-right tabular-nums">{money(c.amount)}</td>
                    <td className={`py-1 text-right tabular-nums ${Number(c.debt) > 0 ? 'font-semibold' : 'text-slate-400'}`}>{money(c.debt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-slate-400">
            {item.add_by && <>Registrado por {item.add_by}{item.add_time && ` el ${item.add_time}`}. </>}
            {item.upd_by && <>Última modificación: {item.upd_by}{item.upd_time && `, ${item.upd_time}`}.</>}
          </p>
        </div>
      )}
      <ConfirmDialog open={deleting} message={`¿Eliminar a ${item?.fullname}? No tiene créditos ni ventas.`}
        onCancel={() => setDeleting(false)} onConfirm={() => del.mutate()} busy={del.isPending} />
    </Modal>
  )
}

function WorkcenterPicker({ value, agreementId, onChange }: { value: Workcenter | null; agreementId: number | null; onChange: (w: Workcenter | null) => void }) {
  const [text, setText] = useState('')
  const [creating, setCreating] = useState(false)
  const can = useCan()
  const q = useDebounced(text.trim())
  const results = useQuery({
    queryKey: ['workcenters', 'pick', q, agreementId],
    queryFn: () => api<ApiList<Workcenter>>('/workcenters', { query: { q, agreement_id: agreementId ?? '', take: 20 } }).then((r) => r.data),
    enabled: q.length >= 2,
  })
  if (value) {
    return (
      <div className="flex items-center gap-2">
        <span className="flex-1 truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm" title={value.address ?? ''}>
          {value.name} <span className="text-xs text-slate-500">· {value.agreement} · {value.ubigeo?.district}</span>
        </span>
        <Button variant="secondary" type="button" onClick={() => onChange(null)}>Cambiar</Button>
      </div>
    )
  }
  return (
    <div className="relative flex gap-2">
      <Input placeholder="Busca la institución…" value={text} onChange={(e) => setText(e.target.value)} />
      {can([UI.instituciones], 'add') && <Button variant="secondary" type="button" title="Nueva institución" onClick={() => setCreating(true)}><Plus size={15} /></Button>}
      {q.length >= 2 && results.data && (
        <ul className="absolute top-full z-10 mt-1 max-h-56 w-full overflow-y-auto pop-in rounded-lg border border-slate-200 bg-surface shadow-lg">
          {results.data.map((w) => (
            <li key={w.id}>
              <button type="button" className="w-full px-3 py-1.5 text-left text-sm hover:bg-brand-50" onClick={() => onChange(w)}>
                {w.name} <span className="text-xs text-slate-500">· {w.agreement} · {w.ubigeo?.district} {w.address && `· ${w.address}`}</span>
              </button>
            </li>
          ))}
          {results.data.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Sin resultados{agreementId ? ' en este convenio' : ''}</li>}
        </ul>
      )}
      {creating && <WorkcenterForm item={null} defaultAgreementId={agreementId} onClose={() => setCreating(false)} onSaved={onChange} />}
    </div>
  )
}
