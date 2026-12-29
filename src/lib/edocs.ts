import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import type { ApiList, ApiResponse, EmissionState } from './types'

/** Emisión electrónica (boletas y facturas enviadas a SUNAT). */
export type EDocStatus = 'PENDIENTE' | 'ENVIANDO' | 'ACEPTADO' | 'OBSERVADO' | 'RECHAZADO' | 'ERROR'
/** La baja de un comprobante ante SUNAT. PROCESO: SUNAT la recibió y todavía no responde. */
export type VoidStatus = 'PENDIENTE' | 'ENVIANDO' | 'PROCESO' | 'ACEPTADO' | 'RECHAZADO' | 'ERROR'
export type Environment = 'OFF' | 'BETA' | 'PRODUCCION'
export type IgvMode = 'GRAVADO' | 'EXONERADO'

/** 01 factura, 03 boleta, 07 nota de crédito, 08 nota de débito. */
export type EDocKind = '01' | '03' | '07' | '08'

export interface EDocRow {
  id: number; kind: EDocKind; label: string; environment: Environment; issued_at: string
  issuer_name: string; issuer_ruc: string; store_name: string; sale_id: number | null
  client_doc: string; client_name: string; total: string
  status: EDocStatus; sunat_code: string | null; sunat_message: string | null; attempts: number; add_by: string | null
  voided_by: string | null // nota de crédito que lo anuló
  void_status: VoidStatus | null // el estado de su baja, si se pidió
}
/** Fila de la lista: las de Unify son importadas y no tienen venta ni estado. */
export type EDocListRow = (EDocRow & { source: 'SISTEMA' }) | (Omit<EDocRow, 'status' | 'sale_id'> & { source: 'UNIFY'; status: null; sale_id: null })
/** De una boleta o factura: sus notas, los motivos con que se le puede emitir otra (vacío si no se puede) y lo que falta acreditar. */
export interface NotesInfo {
  voided_by: string | null; reasons: NoteReason[]; credit_left: string
  notes: { source: 'SISTEMA' | 'UNIFY'; id: number; kind: EDocKind; label: string; code_label: string | null; total: string; status: EDocStatus | null; environment: Environment; void_status: VoidStatus | null }[]
}
export interface ExternalDoc extends NotesInfo {
  environment: Environment; igv_mode: IgvMode // con qué ambiente e IGV saldrían sus notas
  id: number; kind: EDocKind; label: string; issue_date: string; issuer_name: string; issuer_ruc: string
  client_doc_type: string; client_doc: string; client_name: string; taxable: string; exempt: string; igv: string; total: string
  description: string | null; point: string | null; ref: string | null; add_by: string | null; add_time: string
  sales: { sale_id: number; credit_id: number | null; number: string; date: string; items: string[]; by_serial: boolean }[]; unlinked: boolean
  trade_name: string | null; fiscal_address: string | null; in_words: string; qr_svg: string; logo: string | null
}
export const useExternal = (id: number, enabled = true) => useQuery({
  queryKey: ['edocs', 'external', id], enabled, queryFn: () => api<ApiResponse<ExternalDoc>>(`/edocs/external/${id}`).then((r) => r.data),
})
export interface UnifyInfo { missing: string | null; linked: number; issuers: { issuer_id: number; name: string; ruc: string; count: number; date_from: string | null; date_to: string | null }[] }
export interface UnifyImport {
  total: number; new: number; existing: number; date_from: string; date_to: string; amount: string
  kinds: Record<string, number>; points: Record<string, number>; last: Record<string, number>; linked: number | null
}
export interface EDoc extends EDocRow, NotesInfo {
  installments: { num: number; date: string; amount: string }[] // factura al crédito; vacío, al contado
  void: { label: string; name: string; reason: string; status: VoidStatus; sunat_code: string | null; sunat_message: string | null; has_cdr: boolean; add_by: string | null; add_time: string } | null
  void_until: string | null; void_block: string | null // hasta cuándo se puede dar de baja, y por qué no se puede
  voided_by: string | null
  trade_name: string | null; fiscal_address: string | null; address: string
  client_doc_type: '0' | '1' | '6'; client_address: string | null
  igv_mode: IgvMode; taxable: string; exempt: string; igv: string
  items: { code: string; description: string; quantity: number; price: string; total: string; left: number }[] // left: lo que aún se puede acreditar
  in_words: string; digest: string; qr_svg: string; logo: string | null; has_cdr: boolean
  /** De una nota: qué modifica y por qué. */
  note: { ref_id: number; ref_external: boolean; ref_kind: EDocKind; ref_label: string; ref_date: string; code: string; code_label: string; reason: string } | null
}
/** Un comprobante, del sistema o importado. */
export type DocRef = Pick<EDocListRow, 'source' | 'id'>
export interface NoteReason { kind: '07' | '08'; code: string; label: string; scope: 'TODO' | 'PRODUCTOS' | 'MONTO' }
export interface EmissionPoint {
  id: number; issuer_id: number; issuer_name: string; environment: Environment; store_id: number; store_name: string
  establishment_code: string; address: string; ubigeo: string | null; igv_mode: IgvMode
  ticket_series: string; ticket_start: number; invoice_series: string; invoice_start: number; active: boolean
}
export interface Issuer {
  id: number; ruc: string; name: string; trade_name: string | null; address: string | null; environment: Environment
  certificate_ready: boolean; certificate_message: string; certificate_expires: string | null; accepted: number
  logo: string | null
}
/** Una cantidad de una línea y la empresa que la emite, según el almacén del que salió. */
export interface SplitPart {
  line: number; description: string; quantity: number; price: string | null; issuer_id: number | null
  state: 'OK' | 'ELEGIR' | 'SIN_EMPRESA'; options: number[]; warehouses: string[]; issued: string | null
}
export interface SplitCompany { id: number; name: string; environment: Environment; point: EmissionPoint | null }
export interface Split { parts: SplitPart[]; companies: SplitCompany[] }

export interface EmissionConfig {
  missing: string | null; warehouses: { location_id: number; name: string; issuer_id: number | null }[]
  ready: boolean; issuers: Issuer[]; points: EmissionPoint[]
  establishments: { ruc: string; code: string; name: string; address: string }[]
}

export const KIND_LABEL = { '01': 'Factura', '03': 'Boleta', '07': 'Nota de crédito', '08': 'Nota de débito' } as const
export const STATUS: Record<EDocStatus, { label: string; style: string; help: string }> = {
  PENDIENTE: { label: 'Pendiente', style: 'bg-amber-100 text-amber-800', help: 'SUNAT todavía no respondió.' },
  ENVIANDO: { label: 'Enviando', style: 'bg-sky-100 text-sky-800', help: 'Se está enviando a SUNAT.' },
  ACEPTADO: { label: 'Aceptado', style: 'bg-brand-100 text-brand-800', help: 'SUNAT lo aceptó.' },
  OBSERVADO: { label: 'Aceptado con observaciones', style: 'bg-brand-100 text-brand-800', help: 'Es válido. SUNAT dejó observaciones para corregir en los próximos.' },
  RECHAZADO: { label: 'Rechazado', style: 'bg-rose-100 text-rose-800', help: 'No es válido y ese número ya no se usa. Emite uno nuevo.' },
  ERROR: { label: 'Con error', style: 'bg-rose-100 text-rose-800', help: 'SUNAT no lo recibió. Corrige el dato y vuelve a enviarlo con el mismo número.' },
}

const VOIDING = { label: 'Baja en proceso', style: 'bg-amber-100 text-amber-800', help: 'SUNAT todavía no respondió. Mientras tanto el comprobante sigue siendo válido.' }
export const VOID_STATUS: Record<VoidStatus, { label: string; style: string; help: string }> = {
  PENDIENTE: VOIDING, ENVIANDO: VOIDING, PROCESO: VOIDING,
  ACEPTADO: { label: 'De baja', style: 'bg-slate-200 text-slate-700', help: 'SUNAT aceptó la baja: este comprobante ya no es válido.' },
  RECHAZADO: { label: 'Baja rechazada', style: 'bg-rose-100 text-rose-800', help: 'SUNAT no aceptó la baja: el comprobante sigue siendo válido.' },
  ERROR: { label: 'Baja con error', style: 'bg-rose-100 text-rose-800', help: 'SUNAT no recibió la baja: el comprobante sigue siendo válido.' },
}
export const VOID_FAILED: VoidStatus[] = ['RECHAZADO', 'ERROR']
export const voiding = (s?: VoidStatus | null) => !!s && s !== 'ACEPTADO' && !VOID_FAILED.includes(s)

/** Control de emisión de un contrato o de uno de sus productos. */
export const EMISSION: Record<EmissionState, { label: string; style: string; help: string }> = {
  SIN_EMITIR: { label: 'Sin emitir', style: 'bg-amber-100 text-amber-800', help: 'Todavía no tiene comprobante electrónico.' },
  PARCIAL: { label: 'Parcial', style: 'bg-orange-100 text-orange-800', help: 'Una parte ya tiene comprobante y otra no.' },
  POR_CONFIRMAR: { label: 'Por confirmar', style: 'bg-sky-100 text-sky-800', help: 'Está emitido, pero SUNAT todavía no lo aceptó. Revisa el comprobante.' },
  EMITIDO: { label: 'Emitido', style: 'bg-brand-100 text-brand-800', help: 'Todos sus productos tienen comprobante.' },
}
export interface EmissionSummary { since: string | null; states: { state: EmissionState; count: number; missing: string }[] }
export const useEmissionSummary = () =>
  useQuery({ queryKey: ['credits', 'emission'], queryFn: () => api<ApiResponse<EmissionSummary>>('/credits/emission').then((r) => r.data) })

/** Con qué empresas y series puede emitir una tienda. */
export const useEmissionPoints = (storeId: number | null) =>
  useQuery({
    queryKey: ['edocs', 'points', storeId], enabled: !!storeId,
    queryFn: () => api<ApiList<EmissionPoint>>('/edocs/points', { query: { store_id: storeId } }).then((r) => r.data),
  })

/** Al registrar una venta: qué empresa emite cada producto. ``lines``: «producto:cantidad:equipo.equipo». */
export const useDraftSplit = (storeId: number | null, lines: string[], enabled: boolean) =>
  useQuery({
    queryKey: ['edocs', 'split', storeId, lines], enabled: enabled && !!storeId && lines.length > 0,
    queryFn: () => api<ApiResponse<Split>>(`/edocs/split?${new URLSearchParams([['store_id', String(storeId)], ...lines.map((l) => ['line', l])])}`).then((r) => r.data),
  })

/** Configuración completa: solo para quien puede ver esa pantalla. */
export const useEmissionConfig = (enabled = true) =>
  useQuery({ queryKey: ['edocs', 'config'], enabled, queryFn: () => api<ApiResponse<EmissionConfig>>('/edocs/config').then((r) => r.data) })

export const useEDoc = (id: number | null) =>
  useQuery({
    queryKey: ['edocs', 'doc', id], enabled: !!id, queryFn: () => api<ApiResponse<EDoc>>(`/edocs/${id}`).then((r) => r.data),
    refetchInterval: (q) => (q.state.data?.status === 'ENVIANDO' || voiding(q.state.data?.void_status) ? 3000 : false),
  })
