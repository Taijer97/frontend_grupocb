import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Camera, CheckCircle2, FileText, FileUp, QrCode, RefreshCw, Save, Search, XCircle } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import RegisterProgress from '../components/RegisterProgress'
import { Button, ErrorBox, Field, Input, Modal, PageHeader, modalIsOpen } from '../components/ui'
import { api } from '../lib/api'
import { fmtDate, fmtDateTime, money } from '../lib/format'
import { cameraAvailable, isPdf, readQr, readQrFrame } from '../lib/qr'
import { useStamped } from '../lib/registerProgress'
import { toast } from '../lib/toast'

/*
 * Créditos › Evaluación crediticia: socio por DNI (créditos vigentes) + boleta MINEDU leída por su QR
 * (el usuario escribe el captcha del MINEDU) → liquidez con las reglas de la app de asesores.
 */

type Concept = { concepto: string; monto: string }
interface Boleta {
  periodo: string; dni: string; apellidos: string; nombres: string; ugel: string; region: string; cargo: string
  centro_trabajo: string; tipo_servidor: string; regimen_ley: string; situacion: string; entidad_bancaria: string
  ingresos: Concept[]; descuentos: Concept[]
  total_ingresos: string; total_descuentos: string; neto_pagar: string
}
interface OpenCredit { id: number; contract: string; agreement: string | null; date: string; amount: string; debt: string; installment_amount: string | null; next_installment_date: string | null }
interface EvalRow { id: number; period: string; status: Status; capacity: string; cb_discount: string; available: string; system_quota: string; note: string | null; add_by: string | null; add_time: string }
interface CustomerEval {
  dni: string
  customer: { id: number; name: string; agreement: string | null; workcenter: string | null; appointment: string | null; income: string | null; net_income: string | null; credit_limit: string | null; phone: string | null } | null
  credits: OpenCredit[]; system_quota: string; total_debt: string; history: EvalRow[]
}
type Status = 'APROBADO' | 'REDUCIR' | 'SIN_LIQUIDEZ'
type Line = { concepto: string; monto: string; motivo: string }
interface Result {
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
  REDUCIR: { label: 'Solo reduciendo la cuota', cls: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200', icon: <AlertTriangle size={22} /> },
  SIN_LIQUIDEZ: { label: 'Sin liquidez', cls: 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200', icon: <XCircle size={22} /> },
}
const STATUS_SHORT: Record<Status, string> = { APROBADO: 'Aprobado', REDUCIR: 'Reducir cuota', SIN_LIQUIDEZ: 'Sin liquidez' }


export default function CreditEvaluation() {
  const qc = useQueryClient()
  const [sp, setSp] = useSearchParams()
  const dni = sp.get('dni') ?? ''
  const [dniInput, setDniInput] = useState(dni)
  const [boleta, setBoleta] = useState<Boleta | null>(null)
  const [pdf, setPdf] = useState<string | null>(null)
  const [priority, setPriority] = useState(true)
  const [subtract, setSubtract] = useState(false)
  const [note, setNote] = useState('')
  const [savedId, setSavedId] = useState<number | null>(null)
  const [sim, setSim] = useState<string | null>(null) // resumen de la simulación, va en la nota al guardar

  const cust = useQuery({
    queryKey: ['credit-eval', dni],
    queryFn: () => api<{ data: CustomerEval }>('/credit-eval/customer', { query: { dni } }).then((r) => r.data),
    enabled: /^\d{8}$/.test(dni),
  })
  const preview = useQuery({
    queryKey: ['credit-eval-preview', dni, boleta, priority, subtract],
    queryFn: () => api<{ data: Result }>('/credit-eval/preview', { method: 'POST', body: { dni, boleta, priority_mode: priority, subtract_ignored: subtract } }).then((r) => r.data),
    enabled: !!boleta && /^\d{8}$/.test(dni),
  })
  const save = useStamped(
    () => api<{ data: { id: number } }>('/credit-evaluations', { method: 'POST', body: { dni, boleta, priority_mode: priority, subtract_ignored: subtract, note: [note.trim(), sim].filter(Boolean).join(' · ').slice(0, 500) || null } }),
    (r) => { setSavedId(r.data.id); qc.invalidateQueries({ queryKey: ['credit-eval', dni] }) },
  )

  const reset = () => { setBoleta(null); setPdf(null); setNote(''); setSavedId(null); setPriority(true); setSubtract(false) }
  const search = (e: FormEvent) => {
    e.preventDefault()
    const v = dniInput.replace(/\D/g, '')
    if (v.length !== 8) return
    if (v !== dni) reset()
    setSp(v ? { dni: v } : {}, { replace: true })
  }
  const onBoleta = (b: Boleta, p: string | null) => {
    setBoleta(b); setPdf(p); setSavedId(null)
    if (!dni && /^\d{8}$/.test(b.dni)) { setDniInput(b.dni); setSp({ dni: b.dni }, { replace: true }) }
  }
  const openSaved = async (id: number) => {
    const r = await api<{ data: { boleta: Boleta; priority_mode: boolean; subtract_ignored: boolean; note: string | null } }>(`/credit-evaluations/${id}`)
    setBoleta(r.data.boleta); setPdf(null); setPriority(r.data.priority_mode); setSubtract(r.data.subtract_ignored); setNote(r.data.note ?? ''); setSavedId(id)
  }

  const c = cust.data
  return (
    <>
      <PageHeader title="Evaluación crediticia"
        subtitle="Busca al socio por DNI, lee su boleta MINEDU con el QR y mira cuánta cuota puede pagar." />
      {save.showing && boleta && preview.data && (
        <RegisterProgress done={save.done} what="evaluación" customer={c?.customer?.name ?? `${boleta.apellidos} ${boleta.nombres}`}
          details={[`Boleta ${boleta.periodo}`, STATUS_SHORT[preview.data.status], `disponible ${money(preview.data.available)}`]}
          saving="Guardando en el historial del socio" opening="Volviendo a la evaluación…" />
      )}

      <form data-tour="eval-dni" onSubmit={search} className="mb-4 flex flex-wrap items-end gap-2">
        <Field label="DNI del socio" className="w-48">
          <Input inputMode="numeric" maxLength={8} value={dniInput} autoFocus={!dni} placeholder="8 dígitos"
            onChange={(e) => setDniInput(e.target.value.replace(/\D/g, ''))} className="tabular-nums" />
        </Field>
        <Button type="submit" disabled={dniInput.length !== 8}><Search size={15} /> Buscar</Button>
        {(dni || boleta) && <Button type="button" variant="secondary" onClick={() => { reset(); setDniInput(''); setSp({}, { replace: true }) }}>Nueva evaluación</Button>}
      </form>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-4">
          <Section title="Socio y créditos vigentes">
            {!dni ? <p className="text-sm text-slate-500">Escribe el DNI, o lee primero la boleta y se busca solo.</p>
              : cust.isPending ? <p className="text-sm text-slate-500">Buscando…</p>
              : cust.error ? <ErrorBox error={cust.error} />
              : c && <CustomerPanel c={c} onOpen={openSaved} savedId={savedId} />}
          </Section>
          <div data-tour="eval-boleta"><BoletaReader onRead={onBoleta} hasBoleta={!!boleta} /></div>
        </div>

        <div data-tour="eval-resultado" className="space-y-4">
          {!boleta ? (
            <Section title="Resultado">
              <p className="text-sm text-slate-500">Lee la boleta del socio para calcular su liquidez.</p>
            </Section>
          ) : (
            <>
              <ErrorBox error={preview.error} />
              {preview.data && <ResultPanel r={preview.data} priority={priority} subtract={subtract}
                onPriority={setPriority} onSubtract={setSubtract} hasCredits={(c?.credits.length ?? 0) > 0} />}
              {preview.data && c && <Simulator r={preview.data} c={c} onSummary={setSim} />}
              <BoletaPanel b={boleta} pdf={pdf} />
              <Section title={savedId ? 'Evaluación guardada' : 'Guardar evaluación'}>
                <ErrorBox error={save.error} />
                <Field label="Nota">
                  <Input value={note} maxLength={500} disabled={!!savedId} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: pide ampliación de S/ 300 (opcional)" />
                </Field>
                <div className="mt-3 flex justify-end">
                  {savedId
                    ? <span className="text-sm text-emerald-700 dark:text-emerald-300">Guardada en el historial del socio (n.º {savedId}).</span>
                    : <Button disabled={!preview.data || !/^\d{8}$/.test(dni)} onClick={save.run}><Save size={15} /> Guardar evaluación</Button>}
                </div>
              </Section>
            </>
          )}
        </div>
      </div>
    </>
  )
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2>{action}</div>
      {children}
    </section>
  )
}

function CustomerPanel({ c, onOpen, savedId }: { c: CustomerEval; onOpen: (id: number) => void; savedId: number | null }) {
  return (
    <div className="space-y-3 text-sm">
      {c.customer ? (
        <div>
          <div className="font-semibold">{c.customer.name}</div>
          <div className="text-xs text-slate-500">
            DNI {c.dni}{c.customer.agreement && ` · ${c.customer.agreement}`}{c.customer.workcenter && ` · ${c.customer.workcenter}`}
            {c.customer.appointment && ` · ${c.customer.appointment}`}
          </div>
          {(c.customer.income || c.customer.credit_limit) && (
            <div className="mt-1 text-xs text-slate-500">Padrón: ingresos {money(c.customer.income)} · liquidez {money(c.customer.credit_limit)}</div>
          )}
        </div>
      ) : <p className="text-slate-600">No está registrado como socio: no tiene créditos con la cooperativa.</p>}

      {c.credits.length > 0 ? (
        <>
          <table className="w-full text-xs">
            <thead className="text-left text-[11px] text-slate-500 uppercase">
              <tr><th className="py-1">Contrato</th><th className="py-1 text-right">Cuota</th><th className="py-1 text-right">Saldo</th></tr>
            </thead>
            <tbody>
              {c.credits.map((x) => (
                <tr key={x.id} className="border-t border-slate-100">
                  <td className="py-1.5"><span className="font-medium">{x.contract}</span>
                    <div className="text-slate-500">{x.agreement ?? '—'} · {fmtDate(x.date)}</div></td>
                  <td className="py-1.5 text-right tabular-nums">{money(x.installment_amount)}</td>
                  <td className="py-1.5 text-right tabular-nums">{money(x.debt)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-slate-300 font-semibold">
              <tr><td className="py-1.5">Total</td><td className="py-1.5 text-right tabular-nums">{money(c.system_quota)}</td><td className="py-1.5 text-right tabular-nums">{money(c.total_debt)}</td></tr>
            </tfoot>
          </table>
        </>
      ) : c.customer && <p className="text-slate-600">Sin créditos con saldo.</p>}

      {c.history.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-semibold text-slate-500 uppercase">Evaluaciones anteriores</div>
          <ul className="divide-y divide-slate-100 text-xs">
            {c.history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => onOpen(h.id)}
                  className={`flex w-full items-center justify-between gap-2 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-500/10 ${savedId === h.id ? 'font-semibold' : ''}`}>
                  <span><span className="capitalize">{h.period.toLowerCase() || 'boleta'}</span> · {STATUS_SHORT[h.status]}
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

// ---------------------------------------------------------------- lectura de la boleta

function BoletaReader({ onRead, hasBoleta }: { onRead: (b: Boleta, pdf: string | null) => void; hasBoleta: boolean }) {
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
    <Section title={hasBoleta ? 'Leer otra boleta' : 'Boleta de pago (QR)'}>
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
      </div>
      {scan && <QrScanner onClose={() => setScan(false)} onCode={(v) => { setScan(false); go(v) }} />}
      {session && <CaptchaDialog session={session} onClose={() => setSession(null)}
        onRead={(b, p) => { setSession(null); onRead(b, p); toast.success('Boleta leída', `${b.periodo} · ${b.apellidos} ${b.nombres}`) }} />}
    </Section>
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
      <span>{label}{hint && <span className="block text-[11px] font-normal text-slate-500">{hint}</span>}</span>
      <span className="tabular-nums whitespace-nowrap">{minus && Number(value) ? '− ' : ''}{money(value)}</span>
    </div>
  )
}
const names = (ls: Line[]) => ls.length ? ls.map((l) => `${l.concepto} ${money(l.monto)}`).join(' · ') : undefined

function ResultPanel({ r, priority, subtract, onPriority, onSubtract, hasCredits }: {
  r: Result; priority: boolean; subtract: boolean; onPriority: (v: boolean) => void; onSubtract: (v: boolean) => void; hasCredits: boolean
}) {
  const st = STATUS[r.status]
  const diff = Number(r.checks.quota_diff)
  const warnings = [
    !r.checks.dni_match && `El DNI de la boleta (${r.checks.boleta_dni || '—'}) no es el del socio buscado.`,
    r.checks.old && `La boleta tiene ${r.checks.age_months} meses de antigüedad: pide una más reciente.`,
    r.checks.situacion && !/ACTIV/i.test(r.checks.situacion) && `Situación en la boleta: ${r.checks.situacion}.`,
    hasCredits && Math.abs(diff) >= 1 && `El descuento CB de la boleta (${money(r.cb_discount)}) ${diff > 0 ? 'supera' : 'es menor que'} la cuota registrada aquí (${money(r.system_quota)}) por ${money(Math.abs(diff))}.`,
  ].filter(Boolean) as string[]
  return (
    <Section title="Resultado">
      <div className={`mb-3 flex items-start gap-3 rounded-xl border px-4 py-3 ${st.cls}`}>
        {st.icon}
        <div className="min-w-0">
          <div className="font-bold">{st.label}</div>
          <div className="text-sm">
            {r.status === 'APROBADO' && <>Puede pagar hasta <b>{money(r.available)}</b> más de cuota mensual{Number(r.committed) > 0 ? ' (ampliación)' : ''}.</>}
            {r.status === 'REDUCIR' && <>Su cuota con la cooperativa ({money(r.committed)}) supera lo que soporta: la cuota total no debe pasar de <b>{money(r.capacity)}</b>.</>}
            {r.status === 'SIN_LIQUIDEZ' && <>Sus descuentos ya ocupan todo el margen: no soporta cuota con la cooperativa.</>}
          </div>
        </div>
      </div>
      {warnings.length > 0 && (
        <ul className="mb-3 space-y-1 text-sm text-amber-800 dark:text-amber-300">
          {warnings.map((w) => <li key={w} className="flex gap-1.5"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{w}</li>)}
        </ul>
      )}

      <div className="text-sm">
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

      <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={priority} onChange={(e) => onPriority(e.target.checked)} />
          Modo prioridad (descuenta lo no permanente y respeta el orden de los descuentos)</label>
        {priority && <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={subtract} onChange={(e) => onSubtract(e.target.checked)} />
          Restar también los descuentos que figuran después del de la cooperativa</label>}
      </div>
    </Section>
  )
}

// ---------------------------------------------------------------- simulación de un nuevo crédito

const PLAZOS = [6, 8, 10, 12, 13, 14, 15, 16, 18, 20, 24]
const ceilCent = (v: number) => Math.ceil(v * 100 - 1e-6) / 100

/**
 * Contrato nuevo, como se registran aquí: el monto se reparte en cuotas iguales, sin interés.
 * Con refinanciación, el saldo de sus créditos vigentes pasa al contrato nuevo y sus cuotas actuales se reemplazan:
 * el límite es la cuota máxima para la cooperativa. Sin refinanciar, el límite es lo disponible.
 */
function Simulator({ r, c, onSummary }: { r: Result; c: CustomerEval; onSummary: (s: string | null) => void }) {
  const debt = Number(c.total_debt)
  const [refi, setRefi] = useState(debt > 0)
  const [n, setN] = useState(12)
  const [amount, setAmount] = useState('')
  const budget = Math.max(0, Number(refi ? r.capacity : r.available))
  const carried = refi ? debt : 0
  const maxNew = (k: number) => Math.max(0, Math.floor((budget * k - carried) * 100) / 100)
  const amt = Number(amount) || 0
  const total = amt + carried
  const quota = total > 0 ? ceilCent(total / n) : 0
  const fits = quota <= budget + 0.004
  const minN = budget > 0 && total > 0 ? Math.ceil(total / budget - 1e-9) : null

  useEffect(() => {
    onSummary(total > 0
      ? `Simulación: ${amt ? money(amt) : 'sin productos'}${carried ? ` + saldo refinanciado ${money(carried)}` : ''} en ${n} cuotas de ${money(quota)}${fits ? '' : ' (excede)'}`
      : null)
  }, [amt, carried, n, quota, fits, total, onSummary])

  return (
    <Section title="Simulación de nuevo crédito">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Monto de productos (S/)">
          <Input type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Hasta ${money(maxNew(n))}`} className="tabular-nums" />
        </Field>
        <Field label="Cuotas">
          <select value={n} onChange={(e) => setN(Number(e.target.value))}
            className="h-9 w-full rounded-lg border border-slate-300 bg-surface px-2 text-sm">
            {PLAZOS.map((k) => <option key={k} value={k}>{k} meses</option>)}
          </select>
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
      </p>

      {total > 0 && (
        <div className={`mt-3 rounded-xl border px-4 py-3 text-sm ${fits ? STATUS.APROBADO.cls : STATUS.SIN_LIQUIDEZ.cls}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span>Contrato de <b>{money(total)}</b>{carried > 0 && <> ({money(amt)} + saldo {money(carried)})</>} en {n} cuotas</span>
            <span className="text-lg font-bold tabular-nums">{money(quota)} / mes</span>
          </div>
          <div className="mt-1">
            {fits
              ? <>Cabe en su liquidez: le quedan {money(budget - quota)} de margen.</>
              : <>Excede su liquidez por {money(quota - budget)}.{minN && minN <= 60 ? <> Necesita al menos <b>{minN} cuotas</b>, o bajar el monto a {money(maxNew(n))}.</> : <> Baja el monto a {money(maxNew(n))}.</>}</>}
          </div>
        </div>
      )}

      <table className="mt-3 w-full text-xs">
        <thead className="text-left text-[11px] text-slate-500 uppercase">
          <tr><th className="py-1">Plazo</th><th className="py-1 text-right">Monto máximo de productos</th>{refi && debt > 0 && <th className="py-1 text-right">Total del contrato</th>}</tr>
        </thead>
        <tbody>
          {[10, 12, 15, 18, 24].map((k) => (
            <tr key={k} className={`border-t border-slate-100 ${k === n ? 'font-semibold' : ''}`}>
              <td className="py-1.5"><button type="button" className="hover:underline" onClick={() => setN(k)}>{k} cuotas de hasta {money(budget)}</button></td>
              <td className="py-1.5 text-right tabular-nums">{money(maxNew(k))}</td>
              {refi && debt > 0 && <td className="py-1.5 text-right tabular-nums">{money(maxNew(k) + carried)}</td>}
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
      <div className="mb-1 text-[11px] font-semibold text-slate-500 uppercase">{title}</div>
      {items.map((i, n) => (
        <div key={n} className={`flex justify-between gap-2 py-0.5 ${/MULTIPLES\s?CB|COOPMULT/i.test(i.concepto) ? 'font-semibold text-brand-700 dark:text-brand-300' : ''}`}>
          <span className="min-w-0 truncate" title={i.concepto}>{i.concepto}</span><span className="tabular-nums">{money(i.monto)}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 font-semibold"><span>Total</span><span className="tabular-nums">{money(total)}</span></div>
    </div>
  )
  return (
    <Section title={`Boleta · ${b.periodo || 'sin periodo'}`}
      action={pdf && <Button variant="secondary" className="!h-8 !px-2.5 !text-xs" onClick={openPdf}><FileText size={14} /> Ver PDF</Button>}>
      <div className="mb-3 text-sm">
        <div className="font-semibold">{b.apellidos} {b.nombres} <span className="font-normal text-slate-500">· DNI {b.dni}</span></div>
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
