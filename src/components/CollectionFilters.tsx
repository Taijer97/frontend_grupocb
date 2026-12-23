import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAgreements, usePaymentMethods, useStores } from '../lib/catalog'
import { MONTHS } from '../lib/format'
import { Field, Input, Select } from './ui'

const THIS_YEAR = new Date().getFullYear()

export interface CollectionFilterValues {
  year: number
  month: number
  agreementId: string
  methodId: string
  storeId: string
}

export function defaultFilters(): CollectionFilterValues {
  const d = new Date()
  return { year: d.getFullYear(), month: d.getMonth() + 1, agreementId: '', methodId: '1', storeId: '' }
}

export function filterQuery(f: CollectionFilterValues) {
  return { year: f.year, month: f.month, agreement_id: f.agreementId, paymentmethod_id: f.methodId, store_id: f.storeId }
}

/** Periodo (año y mes), convenio, forma de pago y tienda: comunes a Procesar pagos y al Reporte. */
export default function CollectionFilters({ value, onChange, search, onSearch, extra, hideStore }: {
  value: CollectionFilterValues
  onChange: (v: CollectionFilterValues) => void
  search?: string
  onSearch?: (q: string) => void
  extra?: ReactNode
  hideStore?: boolean
}) {
  const agreements = useAgreements()
  const methods = usePaymentMethods()
  const stores = useStores()
  const set = <K extends keyof CollectionFilterValues>(k: K, v: CollectionFilterValues[K]) => onChange({ ...value, [k]: v })

  return (
    <section data-tour="filtros-cobro" className="mb-4 rounded-xl border border-slate-200 bg-surface p-4 shadow-card">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Field label="Año">
          <Select value={value.year} onChange={(e) => set('year', Number(e.target.value))}>
            {Array.from({ length: 9 }, (_, i) => THIS_YEAR + 2 - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
        </Field>
        <Field label="Mes">
          <Select value={value.month} onChange={(e) => set('month', Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Convenio">
          <Select value={value.agreementId} onChange={(e) => set('agreementId', e.target.value)}>
            <option value="">Todos</option>
            {agreements.data?.map((a) => <option key={a.id} value={a.id}>{a.shortname} — {a.name}</option>)}
          </Select>
        </Field>
        <Field label="Forma de pago">
          <Select value={value.methodId} onChange={(e) => set('methodId', e.target.value)}>
            <option value="">Todas</option>
            {methods.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        {!hideStore && <Field label="Tienda">
          <Select value={value.storeId} onChange={(e) => set('storeId', e.target.value)}>
            <option value="">Todas</option>
            {stores.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>}
        {onSearch && (
          <Field label="Buscar" className="col-span-2 sm:col-span-1">
            <div className="relative">
              <Search size={16} className="absolute top-2.5 left-3 text-slate-400" />
              <Input className="pl-9" placeholder="Socio, DNI, cód. o contrato" value={search} onChange={(e) => onSearch(e.target.value)} />
            </div>
          </Field>
        )}
      </div>
      {extra && <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3">{extra}</div>}
    </section>
  )
}
