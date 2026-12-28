import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2, CircleAlert, ImageUp, Pencil, Plus } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, EmptyRow, ErrorBox, Field, Input, Modal, PageHeader, Select } from '../components/ui'
import { api } from '../lib/api'
import { useAllStores } from '../lib/catalog'
import { useEmissionConfig, type EmissionConfig, type EmissionPoint, type Environment, type Issuer } from '../lib/edocs'
import { fmtDate } from '../lib/format'
import { logoPng } from '../lib/logo'
import { UI, useCan } from '../lib/permissions'
import { toast } from '../lib/toast'
import type { ApiResponse } from '../lib/types'

/** Emisión electrónica › Configuración: empresas emisoras y con qué serie e IGV emite cada tienda. */
const ENV: Record<Environment, { label: string; style: string }> = {
  OFF: { label: 'Apagada', style: 'bg-slate-100 text-slate-600' },
  BETA: { label: 'Pruebas', style: 'bg-violet-100 text-violet-800' },
  PRODUCCION: { label: 'Producción', style: 'bg-brand-100 text-brand-800' },
}
const KEY = ['edocs', 'config']

function useSave(path: string, method: 'POST' | 'PUT', done: () => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: unknown) => api<ApiResponse<EmissionConfig>>(path, { method, body }).then((r) => r.data),
    onSuccess: (r) => { qc.setQueryData(KEY, r); void qc.invalidateQueries({ queryKey: ['edocs', 'points'] }); toast.success('Configuración guardada'); done() },
  })
}

export default function EDocConfig() {
  const can = useCan()
  const editable = can([UI.emisionConfig], 'edit')
  const q = useEmissionConfig()
  const [issuer, setIssuer] = useState<Issuer | 'new' | null>(null)
  const [point, setPoint] = useState<EmissionPoint | 'new' | null>(null)
  const c = q.data
  const withoutPoint = c?.issuers.filter((i) => i.environment !== 'OFF' && !c.points.some((p) => p.issuer_id === i.id && p.active)) ?? []
  return (
    <>
      <PageHeader title="Configuración de emisión" subtitle="Empresas que emiten boletas y facturas electrónicas, y con qué serie e IGV lo hace cada tienda."
        actions={<Link to="/emision/comprobantes"><Button variant="secondary"><ArrowLeft size={15} /> Comprobantes</Button></Link>} />
      <ErrorBox error={q.error} />
      {q.isPending && <p className="text-sm text-slate-500">Cargando…</p>}
      {c && !c.ready && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Falta crear una tabla de la emisión electrónica. Con tu cuenta de administrador de MySQL, ejecuta el archivo <b>sql/{c.missing}</b> del backend y vuelve a abrir esta pantalla.
        </div>
      )}
      {c?.ready && <>
        <section className="mb-6">
          <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold text-slate-800">Empresas</h2>
            {can([UI.emisionConfig], 'add') && <Button variant="secondary" onClick={() => setIssuer('new')}><Plus size={15} /> Agregar empresa</Button>}</div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {c.issuers.map((i) => (
              <article key={i.id} className="flex flex-col rounded-xl border border-slate-200 bg-surface p-4 text-sm shadow-card">
                <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{i.name}</h3>
                  <span className={`shrink-0 rounded px-1.5 py-px text-[0.6875rem] font-semibold ${ENV[i.environment].style}`}>{ENV[i.environment].label}</span></div>
                <p className="text-xs text-slate-500">RUC {i.ruc}</p>
                <p className="mt-1 text-xs text-slate-500">{i.address ?? 'Falta el domicilio fiscal'}</p>
                <Logo issuer={i} editable={editable} />
                <p className={`mt-3 flex gap-1.5 text-xs ${i.certificate_ready ? 'text-brand-700' : 'text-amber-700'}`}>
                  {i.certificate_ready ? <CheckCircle2 size={14} className="mt-px shrink-0" /> : <CircleAlert size={14} className="mt-px shrink-0" />}
                  <span>{i.certificate_message}{i.certificate_expires && ` Vence el ${fmtDate(i.certificate_expires)}.`}</span></p>
                <div className="mt-auto flex items-center justify-between pt-3 text-xs text-slate-500"><span>{i.accepted} comprobante{i.accepted === 1 ? '' : 's'} aceptado{i.accepted === 1 ? '' : 's'}</span>
                  {editable && <Button variant="ghost" onClick={() => setIssuer(i)}><Pencil size={14} /> Editar</Button>}</div>
              </article>
            ))}
            {c.issuers.length === 0 && <p className="text-sm text-slate-500">Aún no hay empresas.</p>}
          </div>
        </section>
        <Warehouses config={c} editable={editable} />
        <section>
          <div className="mb-2 flex items-center justify-between gap-2"><div><h2 className="font-semibold text-slate-800">Puntos de emisión</h2>
            <p className="text-xs text-slate-500">Uno por cada tienda y empresa. Usa series distintas a las del sistema anterior.</p></div>
            {can([UI.emisionConfig], 'add') && <Button variant="secondary" disabled={!c.issuers.length} onClick={() => setPoint('new')}><Plus size={15} /> Agregar punto</Button>}</div>
          {withoutPoint.length > 0 && (
            <p className="mb-2 flex gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><CircleAlert size={16} className="mt-0.5 shrink-0" />
              <span><b>Falta un paso:</b> {withoutPoint.map((i) => i.name).join(', ')} todavía no puede emitir. Agrega un punto de emisión para su tienda.</span></p>
          )}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface shadow-card">
            <table className="rtable w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                <tr><th className="px-3 py-2">Tienda</th><th className="px-3 py-2">Empresa</th><th className="px-3 py-2">Establecimiento</th><th className="px-3 py-2">Boletas</th><th className="px-3 py-2">Facturas</th><th className="px-3 py-2">IGV</th><th className="px-3 py-2">Estado</th><th /></tr>
              </thead>
              <tbody>
                {c.points.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="rt-title px-3 py-2 font-medium">{p.store_name}</td><td className="px-3 py-2 text-xs">{p.issuer_name}</td>
                    <td className="px-3 py-2 text-xs">{p.establishment_code} · {p.address}</td>
                    <td className="px-3 py-2 font-mono text-xs">{p.ticket_series}</td><td className="px-3 py-2 font-mono text-xs">{p.invoice_series}</td>
                    <td className="px-3 py-2">{p.igv_mode === 'GRAVADO' ? 'Con IGV 18 %' : 'Exonerado'}</td>
                    <td className="px-3 py-2"><Badge ok={p.active}>{p.active ? 'Activo' : 'Inactivo'}</Badge></td>
                    <td className="px-3 py-2 text-right">{editable && <Button variant="ghost" onClick={() => setPoint(p)}><Pencil size={14} /> Editar</Button>}</td>
                  </tr>
                ))}
                {c.points.length === 0 && <EmptyRow cols={8}>Agrega un punto de emisión para que una tienda pueda emitir.</EmptyRow>}
              </tbody>
            </table>
          </div>
        </section>
        {issuer && <IssuerForm issuer={issuer === 'new' ? null : issuer} onClose={() => setIssuer(null)} />}
        {point && <PointForm config={c} point={point === 'new' ? null : point} onClose={() => setPoint(null)} />}
      </>}
    </>
  )
}

/** Logo que sale en las boletas y facturas impresas de la empresa. Se ve sobre blanco, como en el papel. */
function Logo({ issuer, editable }: { issuer: Issuer; editable: boolean }) {
  const qc = useQueryClient()
  const file = useRef<HTMLInputElement>(null)
  const save = useMutation({
    mutationFn: async (f: File | null) =>
      api<ApiResponse<EmissionConfig>>(`/edocs/issuers/${issuer.id}/logo`, { method: 'PUT', body: { image: f && await logoPng(f) } }).then((r) => r.data),
    onSuccess: (r, f) => { qc.setQueryData(KEY, r); void qc.invalidateQueries({ queryKey: ['edocs', 'doc'] }); toast.success(f ? 'Logo guardado' : 'Logo quitado') },
    onError: (e) => toast.error('No se pudo guardar el logo', e.message),
  })
  if (!issuer.logo && !editable) return null
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {issuer.logo && <img src={issuer.logo} alt={`Logo de ${issuer.name}`} className="h-14 max-w-40 rounded border border-slate-200 bg-[#fff] object-contain p-1" />}
      {editable && <>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label={`Logo de ${issuer.name}`}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) save.mutate(f) }} />
        <Button variant="secondary" disabled={save.isPending} onClick={() => file.current?.click()}><ImageUp size={14} /> {save.isPending ? 'Guardando…' : issuer.logo ? 'Cambiar logo' : 'Subir logo'}</Button>
        {issuer.logo && <Button variant="ghost" disabled={save.isPending} onClick={() => save.mutate(null)}>Quitar</Button>}
      </>}
    </div>
  )
}

/** Cada almacén es de una empresa: ella emite el comprobante de lo que salió de ahí. */
function Warehouses({ config, editable }: { config: EmissionConfig; editable: boolean }) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: (v: { id: number; issuer: number | null }) =>
      api<ApiResponse<EmissionConfig>>(`/edocs/warehouses/${v.id}`, { method: 'PUT', body: { issuer_id: v.issuer } }).then((r) => r.data),
    onSuccess: (r) => { qc.setQueryData(KEY, r); void qc.invalidateQueries({ queryKey: ['edocs'] }); toast.success('Empresa del almacén guardada') },
  })
  const without = config.warehouses.filter((w) => !w.issuer_id).length
  return (
    <section className="mb-6">
      <h2 className="font-semibold text-slate-800">Empresa de cada almacén</h2>
      <p className="mb-2 text-xs text-slate-500">Cada empresa emite solo lo que salió de sus almacenes. Si una venta lleva productos de dos empresas, salen dos comprobantes.</p>
      <ErrorBox error={save.error} />
      {without > 0 && <p className="mb-2 flex gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><CircleAlert size={16} className="mt-0.5 shrink-0" />
        <span>{without === 1 ? 'Un almacén no tiene' : `${without} almacenes no tienen`} empresa: lo que salga de ahí no se puede emitir.</span></p>}
      <div className="grid gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-surface p-4 shadow-card md:grid-cols-2">
        {config.warehouses.map((w) => (
          <label key={w.location_id} className="flex flex-wrap items-center gap-2 text-sm"><span className="min-w-0 flex-1 basis-36 font-medium">{w.name}</span>
            <Select className="sm:!w-64" disabled={!editable || save.isPending} value={w.issuer_id ?? ''} onChange={(e) => save.mutate({ id: w.location_id, issuer: Number(e.target.value) || null })}>
              <option value="">— Sin empresa —</option>{config.issuers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </Select></label>
        ))}
        {config.warehouses.length === 0 && <p className="text-sm text-slate-500">No hay almacenes registrados.</p>}
      </div>
    </section>
  )
}

function IssuerForm({ issuer, onClose }: { issuer: Issuer | null; onClose: () => void }) {
  const [v, setV] = useState({ ruc: issuer?.ruc ?? '', name: issuer?.name ?? '', trade_name: issuer?.trade_name ?? '', address: issuer?.address ?? '', environment: issuer?.environment ?? 'OFF' as Environment })
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }))
  const save = useSave(issuer ? `/edocs/issuers/${issuer.id}` : '/edocs/issuers', issuer ? 'PUT' : 'POST', onClose)
  const goingLive = v.environment === 'PRODUCCION' && issuer?.environment !== 'PRODUCCION'
  return (
    <Modal open title={issuer ? 'Editar empresa' : 'Agregar empresa'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" form="issuer-form" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar'}</Button></>}>
      <form id="issuer-form" className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate({ ...v, trade_name: v.trade_name || null, address: v.address || null }) }}>
        <ErrorBox error={save.error} />
        <Field label="RUC *"><Input required disabled={!!issuer} inputMode="numeric" pattern="\d{11}" maxLength={11} title="11 dígitos" value={v.ruc} onChange={(e) => set({ ruc: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Razón social *"><Input required maxLength={255} value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Nombre comercial"><Input maxLength={255} value={v.trade_name} onChange={(e) => set({ trade_name: e.target.value })} /></Field>
        <Field label="Domicilio fiscal"><Input maxLength={255} value={v.address} onChange={(e) => set({ address: e.target.value })} /></Field>
        <Field label="Emisión">
          <Select value={v.environment} onChange={(e) => set({ environment: e.target.value as Environment })}>
            <option value="OFF">Apagada: no emite</option><option value="BETA">Pruebas: ambiente beta de SUNAT, sin valor legal</option><option value="PRODUCCION">Producción: comprobantes con valor legal</option>
          </Select>
        </Field>
        {v.environment === 'BETA' && <p className="text-xs text-slate-500">Las ventas se siguen registrando con el talonario. Desde el detalle de una venta podrás emitir comprobantes de prueba.</p>}
        {goingLive && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Desde ahora, las ventas de sus tiendas emitirán comprobantes reales y se enviarán a SUNAT. Antes confirma con tu contador las series, el IGV y las direcciones.</p>}
        {issuer && !issuer.certificate_ready && <p className="text-xs text-slate-500">El certificado y el usuario SOL se copian directamente en el servidor, no desde aquí. {issuer.certificate_message}</p>}
      </form>
    </Modal>
  )
}

function PointForm({ config, point, onClose }: { config: EmissionConfig; point: EmissionPoint | null; onClose: () => void }) {
  const stores = useAllStores()
  const [v, setV] = useState({
    issuer_id: String(point?.issuer_id ?? config.issuers[0]?.id ?? ''), store_id: String(point?.store_id ?? ''), establishment_code: point?.establishment_code ?? '0000',
    address: point?.address ?? '', ubigeo: point?.ubigeo ?? '', igv_mode: point?.igv_mode ?? '', ticket_series: point?.ticket_series ?? '', ticket_start: String(point?.ticket_start ?? 1),
    invoice_series: point?.invoice_series ?? '', invoice_start: String(point?.invoice_start ?? 1), active: point?.active ?? true,
  })
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }))
  const save = useSave(point ? `/edocs/points/${point.id}` : '/edocs/points', point ? 'PUT' : 'POST', onClose)
  const ruc = config.issuers.find((i) => String(i.id) === v.issuer_id)?.ruc
  const known = config.establishments.filter((e) => e.ruc === ruc)
  const num = (s: string) => s.replace(/\D/g, '')
  return (
    <Modal wide open title={point ? 'Editar punto de emisión' : 'Agregar punto de emisión'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" form="point-form" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar'}</Button></>}>
      <form id="point-form" className="grid grid-cols-1 gap-3 sm:grid-cols-4"
        onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate({ ...v, issuer_id: Number(v.issuer_id), store_id: Number(v.store_id), ubigeo: v.ubigeo || null, ticket_start: Number(v.ticket_start), invoice_start: Number(v.invoice_start) }) }}>
        {save.error && <div className="sm:col-span-4"><ErrorBox error={save.error} /></div>}
        <Field label="Empresa *" className="sm:col-span-2"><Select required value={v.issuer_id} onChange={(e) => set({ issuer_id: e.target.value })}>{config.issuers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</Select></Field>
        <Field label="Tienda *" className="sm:col-span-2"><Select required value={v.store_id} onChange={(e) => set({ store_id: e.target.value })}><option value="">— Elegir —</option>{stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        {known.length > 0 && (
          <Field label="Copiar de un establecimiento registrado" className="sm:col-span-4">
            <Select value="" onChange={(e) => { const x = known[Number(e.target.value)]; if (x) set({ establishment_code: x.code, address: x.address }) }}>
              <option value="">— Elegir para llenar el código y la dirección —</option>{known.map((x, i) => <option key={`${x.code}${x.name}`} value={i}>{x.code} · {x.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Código SUNAT *"><Input required pattern="\d{4}" maxLength={4} title="4 dígitos; 0000 es el domicilio fiscal" value={v.establishment_code} onChange={(e) => set({ establishment_code: num(e.target.value) })} /></Field>
        <Field label="Dirección *" className="sm:col-span-2"><Input required minLength={3} maxLength={255} value={v.address} onChange={(e) => set({ address: e.target.value })} /></Field>
        <Field label="Ubigeo"><Input pattern="\d{6}" maxLength={6} title="6 dígitos, por ejemplo 250101" placeholder="250101" value={v.ubigeo} onChange={(e) => set({ ubigeo: num(e.target.value) })} /></Field>
        <Field label="Serie de boletas *"><Input required pattern="B[A-Za-z0-9]{3}" maxLength={4} title="B y 3 caracteres, por ejemplo B101" placeholder="B101" value={v.ticket_series} onChange={(e) => set({ ticket_series: e.target.value.toUpperCase() })} /></Field>
        <Field label="Primer número"><Input required inputMode="numeric" value={v.ticket_start} onChange={(e) => set({ ticket_start: num(e.target.value) })} /></Field>
        <Field label="Serie de facturas *"><Input required pattern="F[A-Za-z0-9]{3}" maxLength={4} title="F y 3 caracteres, por ejemplo F101" placeholder="F101" value={v.invoice_series} onChange={(e) => set({ invoice_series: e.target.value.toUpperCase() })} /></Field>
        <Field label="Primer número"><Input required inputMode="numeric" value={v.invoice_start} onChange={(e) => set({ invoice_start: num(e.target.value) })} /></Field>
        <Field label="IGV *" className="sm:col-span-2"><Select required value={v.igv_mode} onChange={(e) => set({ igv_mode: e.target.value as typeof v.igv_mode })}><option value="">— Elegir —</option><option value="GRAVADO">Con IGV: los precios ya lo incluyen</option><option value="EXONERADO">Exonerado (Amazonía)</option></Select></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2 sm:pt-6"><input type="checkbox" checked={v.active} onChange={(e) => set({ active: e.target.checked })} /> Activo</label>
        <p className="text-xs text-slate-500 sm:col-span-4">No repitas una serie que todavía use el sistema anterior: SUNAT rechaza los números repetidos.</p>
      </form>
    </Modal>
  )
}
