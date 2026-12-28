import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, Download, FileUp, GraduationCap, RefreshCw, School, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import RegisterProgress from '../components/RegisterProgress'
import { Button, ErrorBox, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { downloadFile } from '../lib/download'
import { useCan, UI } from '../lib/permissions'
import { useStamped } from '../lib/registerProgress'
import { toast } from '../lib/toast'

type Kind = 'docentes' | 'instituciones'
interface ImportRow { row: number; action: 'CREATE' | 'UPDATE' | 'ERROR'; key: string; label: string; message: string | null }
interface ImportOut { kind: Kind; total: number; create: number; update: number; errors: number; rows: ImportRow[]; applied: boolean }

const KINDS: { kind: Kind; label: string; icon: typeof School; hint: string }[] = [
  { kind: 'docentes', label: 'Docentes', icon: GraduationCap, hint: 'Se buscan por DNI: si ya existe se actualiza, si no se crea. Las celdas vacías no borran datos.' },
  { kind: 'instituciones', label: 'Instituciones educativas', icon: School, hint: 'Se buscan por nombre, convenio y distrito. Importa primero las instituciones y luego los docentes.' },
]
const ACTION = {
  CREATE: { label: 'Nuevo', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300' },
  UPDATE: { label: 'Actualiza', cls: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300' },
  ERROR: { label: 'Error', cls: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300' },
}

const toB64 = (f: File) => new Promise<string>((ok, fail) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).split(',')[1] ?? '')
  r.onerror = () => fail(r.error)
  r.readAsDataURL(f)
})

/** Administración › Importar datos: docentes e instituciones desde .csv o .xlsx, con revisión antes de guardar. */
export default function AdminImport() {
  const can = useCan()
  const qc = useQueryClient()
  const [kind, setKind] = useState<Kind>('docentes')
  const [file, setFile] = useState<{ name: string; b64: string } | null>(null)
  const [onlyErrors, setOnlyErrors] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const stats = useQuery({ queryKey: ['import-stats'], queryFn: () => api<Record<Kind, number>>('/admin/import/stats') })

  const preview = useMutation({
    mutationFn: (f: { name: string; b64: string }) => api<ImportOut>(`/admin/import/${kind}/preview`, { method: 'POST', body: { filename: f.name, content_b64: f.b64 } }),
  })
  const run = useStamped(() => api<ImportOut>(`/admin/import/${kind}`, { method: 'POST', body: { filename: file!.name, content_b64: file!.b64 } }),
    () => {
      qc.invalidateQueries({ queryKey: ['import-stats'] })
      qc.invalidateQueries({ queryKey: [kind === 'docentes' ? 'teachers' : 'workcenters'] })
    },
    () => { preview.reset(); setFile(null) })

  const pick = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 10 * 1024 * 1024) { toast.error('Archivo muy grande', 'Máximo 10 MB'); return }
    const next = { name: f.name, b64: await toB64(f) }
    setFile(next)
    run.reset()
    preview.mutate(next)
  }
  const choose = (k: Kind) => { setKind(k); setFile(null); preview.reset(); run.reset() }
  const p = preview.data
  const rows = (p?.rows ?? []).filter((r) => !onlyErrors || r.action === 'ERROR')
  const info = KINDS.find((k) => k.kind === kind)!
  const counted = (run.done && run.data) || p // lo revisado y, al terminar, lo que de verdad se guardó

  return (
    <>
      <PageHeader title="Importar datos" subtitle="Carga masiva de docentes e instituciones educativas desde un archivo .csv o Excel (.xlsx)." />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {KINDS.map((k) => (
          <button key={k.kind} type="button" onClick={() => choose(k.kind)}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left shadow-card transition ${kind === k.kind ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500 dark:bg-brand-500/10' : 'border-slate-200 bg-surface hover:border-slate-300'}`}>
            <span className={`flex size-10 items-center justify-center rounded-lg ${kind === k.kind ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'}`}><k.icon size={20} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{k.label}</span>
              <span className="text-xs text-slate-500">{stats.data ? `${stats.data[k.kind].toLocaleString('en-US')} registrados` : '…'}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
        <p className="mb-3 text-sm text-slate-600">{info.hint} También se acepta el formato del sistema anterior.</p>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={input} type="file" accept=".csv,.xlsx,.txt" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
          <Button onClick={() => input.current?.click()} disabled={!can([UI.importar], 'add') || preview.isPending}>
            <FileUp size={16} /> {file ? 'Elegir otro archivo' : 'Seleccionar archivo'}
          </Button>
          <Button variant="secondary" onClick={async () => { try { toast.success('Formato descargado', await downloadFile(`/admin/import/${kind}/format.csv`)) } catch (e) { toast.error('No se pudo descargar', (e as Error).message) } }}>
            <Download size={16} /> Descargar formato
          </Button>
          {file && <span className="truncate text-sm text-slate-600">{file.name}</span>}
          {preview.isPending && <span className="inline-flex items-center gap-1 text-sm text-slate-500"><RefreshCw size={14} className="animate-spin" /> Revisando…</span>}
        </div>
      </div>

      <ErrorBox error={preview.error ?? run.error} />

      {p && (
        <div className="rounded-xl border border-slate-200 bg-surface shadow-card">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-200 px-4 py-3 text-sm">
            <span><b className="tabular-nums">{p.total}</b> filas</span>
            <span className="text-emerald-700 dark:text-emerald-300"><b className="tabular-nums">{p.create}</b> nuevos</span>
            <span className="text-blue-700 dark:text-blue-300"><b className="tabular-nums">{p.update}</b> se actualizan</span>
            <span className="text-rose-700 dark:text-rose-300"><b className="tabular-nums">{p.errors}</b> con error</span>
            {p.errors > 0 && <label className="flex items-center gap-1.5 text-slate-600"><input type="checkbox" className="accent-brand-600" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} /> Solo errores</label>}
            <div className="ml-auto">
              <Button onClick={run.run} disabled={p.create + p.update === 0}>
                <Upload size={16} /> Importar {p.create + p.update} filas
              </Button>
            </div>
          </div>
          {p.errors > 0 && <p className="flex items-center gap-1.5 border-b border-slate-100 bg-amber-50 px-4 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"><CircleAlert size={14} /> Las filas con error no se importan. Corrígelas en el archivo y vuelve a subirlo.</p>}
          <div className="max-h-[55vh] overflow-auto">
            <table className="rtable w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-left text-[0.6875rem] font-semibold tracking-wide text-slate-500 uppercase">
                <tr><th className="px-3 py-2">Fila</th><th className="px-3 py-2">Resultado</th><th className="px-3 py-2">{kind === 'docentes' ? 'DNI' : 'Convenio'}</th>
                  <th className="px-3 py-2">{kind === 'docentes' ? 'Docente' : 'Institución'}</th><th className="px-3 py-2">Detalle</th></tr>
              </thead>
              <tbody>
                {rows.slice(0, 1000).map((r) => (
                  <tr key={r.row} className="border-t border-slate-100">
                    <td className="px-3 py-1.5 text-xs text-slate-500 tabular-nums">{r.row}</td>
                    <td className="px-3 py-1.5"><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${ACTION[r.action].cls}`}>{ACTION[r.action].label}</span></td>
                    <td className="px-3 py-1.5 font-mono text-xs">{r.key}</td>
                    <td className="px-3 py-1.5">{r.label}</td>
                    <td className="px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300">{r.message}</td>
                  </tr>
                ))}
                {rows.length > 1000 && <tr><td colSpan={5} className="px-3 py-2 text-center text-xs text-slate-500">Se muestran las primeras 1,000 filas.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {run.showing && counted && (
        <RegisterProgress done={run.done} what="importación" customer={file?.name ?? info.label}
          details={[info.label, `${counted.create} nuevos`, `${counted.update} actualizados`, ...(counted.errors ? [`${counted.errors} con error (omitidos)`] : [])]}
          saving="Guardando las filas revisadas" opening="Volviendo a Importar datos…" slowNote="Sigue en proceso; con muchas filas puede tardar." />
      )}
      {run.data && !run.showing && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-300"><CircleCheck size={16} /> Última importación: {run.data.create} nuevos y {run.data.update} actualizados{run.data.errors ? `; ${run.data.errors} con error, omitidos` : ''}.</p>
      )}
    </>
  )
}
