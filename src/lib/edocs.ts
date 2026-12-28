import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import type { ApiList, ApiResponse } from './types'

/** Emisión electrónica (boletas y facturas enviadas a SUNAT). */
export type EDocStatus = 'PENDIENTE' | 'ENVIANDO' | 'ACEPTADO' | 'OBSERVADO' | 'RECHAZADO' | 'ERROR'
export type Environment = 'OFF' | 'BETA' | 'PRODUCCION'
export type IgvMode = 'GRAVADO' | 'EXONERADO'

export interface EDocRow {
  id: number; kind: '01' | '03'; label: string; environment: Environment; issued_at: string
  issuer_name: string; issuer_ruc: string; store_name: string; sale_id: number
  client_doc: string; client_name: string; total: string
  status: EDocStatus; sunat_code: string | null; sunat_message: string | null; attempts: number; add_by: string | null
}
export interface EDoc extends EDocRow {
  trade_name: string | null; fiscal_address: string | null; address: string
  client_doc_type: '0' | '1' | '6'; client_address: string | null
  igv_mode: IgvMode; taxable: string; exempt: string; igv: string
  items: { code: string; description: string; quantity: number; price: string; total: string }[]
  in_words: string; digest: string; qr_svg: string; has_cdr: boolean
}
export interface EmissionPoint {
  id: number; issuer_id: number; issuer_name: string; environment: Environment; store_id: number; store_name: string
  establishment_code: string; address: string; ubigeo: string | null; igv_mode: IgvMode
  ticket_series: string; ticket_start: number; invoice_series: string; invoice_start: number; active: boolean
}
export interface Issuer {
  id: number; ruc: string; name: string; trade_name: string | null; address: string | null; environment: Environment
  certificate_ready: boolean; certificate_message: string; certificate_expires: string | null; accepted: number
}
export interface EmissionConfig {
  ready: boolean; issuers: Issuer[]; points: EmissionPoint[]
  establishments: { ruc: string; code: string; name: string; address: string }[]
}

export const KIND_LABEL = { '01': 'Factura', '03': 'Boleta' } as const
export const STATUS: Record<EDocStatus, { label: string; style: string; help: string }> = {
  PENDIENTE: { label: 'Pendiente', style: 'bg-amber-100 text-amber-800', help: 'SUNAT todavía no respondió.' },
  ENVIANDO: { label: 'Enviando', style: 'bg-sky-100 text-sky-800', help: 'Se está enviando a SUNAT.' },
  ACEPTADO: { label: 'Aceptado', style: 'bg-brand-100 text-brand-800', help: 'SUNAT lo aceptó.' },
  OBSERVADO: { label: 'Aceptado con observaciones', style: 'bg-brand-100 text-brand-800', help: 'Es válido. SUNAT dejó observaciones para corregir en los próximos.' },
  RECHAZADO: { label: 'Rechazado', style: 'bg-rose-100 text-rose-800', help: 'No es válido y ese número ya no se usa. Emite uno nuevo desde la venta.' },
  ERROR: { label: 'Con error', style: 'bg-rose-100 text-rose-800', help: 'SUNAT no lo recibió. Corrige el dato y vuelve a enviarlo con el mismo número.' },
}

/** Con qué empresas y series puede emitir una tienda. */
export const useEmissionPoints = (storeId: number | null) =>
  useQuery({
    queryKey: ['edocs', 'points', storeId], enabled: !!storeId,
    queryFn: () => api<ApiList<EmissionPoint>>('/edocs/points', { query: { store_id: storeId } }).then((r) => r.data),
  })

export const useEDoc = (id: number | null) =>
  useQuery({
    queryKey: ['edocs', 'doc', id], enabled: !!id, queryFn: () => api<ApiResponse<EDoc>>(`/edocs/${id}`).then((r) => r.data),
    refetchInterval: (q) => (q.state.data?.status === 'ENVIANDO' ? 3000 : false),
  })
