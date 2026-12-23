import CountUp from '../components/CountUp'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, ArrowRight as ArrowNext, Banknote, ArrowRight, Pin, X, FileSignature, HandCoins, Package, Receipt, ShoppingCart, Truck, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FirstStepsCard } from '../components/FirstSteps'
import PinButton from '../components/PinButton'
import { PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { FestiveBanner } from '../components/Festive'
import { useAuth } from '../lib/auth'
import { fmtDate, money, isoDate } from '../lib/format'
import { QUICK_ACTIONS } from '../lib/menu'
import { useCanGo } from '../lib/menuConfig'
import { MAX_PINS, pinInfo, usePins } from '../lib/pins'
import { UI, useCanOpen } from '../lib/permissions'
import type { ApiList, SaleSummary } from '../lib/types'


function useTotal(path: string, enabled: boolean, query: Record<string, string | number> = {}) {
  return useQuery({
    enabled, // sin permiso no se pide (el servidor lo negaría)
    queryKey: ['count', path, query],
    queryFn: () => api<ApiList<unknown>>(path, { query: { ...query, take: 1 } }).then((r) => r.total),
  })
}

const ACTION_ICONS: Record<string, LucideIcon> = {
  '/creditos/contrato': FileSignature,
  '/creditos/venta-boleta': Receipt,
  '/creditos/venta-factura': Receipt,
  '/compras/nueva': ShoppingCart,
  '/compras/movimientos/nuevo': Truck,
  '/cobranzas/procesar-pagos': Banknote,
}

const VOUCHER: Record<SaleSummary['voucher_type'], string> = { C: 'Contrato', T: 'Boleta', I: 'Factura' }

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

export default function Dashboard() {
  const { user } = useAuth()
  const [now] = useState(() => new Date())
  const monthStart = isoDate(new Date(now.getFullYear(), now.getMonth(), 1))
  const today = isoDate(now)
  const can = useCanOpen()
  const go = useCanGo()
  const seesSales = can([UI.ventas])

  const kpis: { label: string; hint: string; icon: LucideIcon; to: string; value: number | undefined; tone?: 'warn' }[] = [
    { label: 'Créditos con cuotas vencidas', hint: 'Necesitan cobranza', icon: AlertTriangle, to: '/creditos?estado=OVERDUE', value: useTotal('/credits', can([UI.creditos]), { state: 'OVERDUE' }).data, tone: 'warn' },
    { label: 'Créditos por cobrar', hint: 'Con saldo pendiente', icon: HandCoins, to: '/creditos?estado=PENDING', value: useTotal('/credits', can([UI.creditos]), { state: 'PENDING' }).data },
    { label: 'Ventas del mes', hint: 'Contratos, boletas y facturas', icon: Receipt, to: '/creditos/ventas', value: useTotal('/sales', seesSales, { date_from: monthStart, date_to: today }).data },
    { label: 'Productos', hint: 'En el catálogo', icon: Package, to: '/catalogo/productos', value: useTotal('/products', can([UI.productos])).data },
  ]

  const recent = useQuery({
    enabled: seesSales,
    queryKey: ['sales', 'recent'],
    queryFn: () => api<ApiList<SaleSummary>>('/sales', { query: { take: 6 } }).then((r) => r.data),
  })

  return (
    <>
      <PageHeader title={`${greeting()}, ${user?.firstname ?? ''}`} />
      <p className="-mt-3 mb-5 text-sm text-slate-500 first-letter:uppercase">
        {now.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </p>
      <FestiveBanner name={user?.firstname} />
      <FirstStepsCard />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {kpis.filter((k) => go(k.to.split('?')[0])).map(({ label, hint, icon: Icon, to, value, tone }) => (
          <Link key={label} to={to}
            className="group rounded-xl border border-slate-200 bg-surface shadow-card p-4 shadow-card transition hover:border-brand-500 hover:shadow">
            <div className="flex items-start justify-between">
              <span className={`grid size-9 place-items-center rounded-md ${tone === 'warn' && value ? 'bg-amber-50 text-amber-600' : 'bg-brand-50 text-brand-600'}`}>
                <Icon size={18} />
              </span>
              <ArrowRight size={16} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
            </div>
            <div className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">
              {value === undefined ? <span className="inline-block h-8 w-14 animate-pulse rounded bg-slate-200 align-middle" /> : <CountUp text={value.toLocaleString('es-PE')} />}
            </div>
            <div className="text-sm font-medium text-slate-700">{label}</div>
            <div className="hidden text-xs text-slate-500 sm:block">{hint}</div>
          </Link>
        ))}
      </div>

      <PinnedSection can={go} />

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-surface shadow-card shadow-card">
          <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">Acciones rápidas</h2>
          <ul className="divide-y divide-slate-100">
            {QUICK_ACTIONS.filter((a) => go(a.path)).map((a) => {
              const Icon = ACTION_ICONS[a.path] ?? ArrowRight
              return (
                <li key={a.path}>
                  <Link to={a.path} className="group flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                    <Icon size={17} className="text-brand-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-slate-800">{a.label}</span>
                      <span className="block truncate text-xs text-slate-500">{a.hint}</span>
                    </span>
                    <PinButton path={a.path} always />
                  </Link>
                </li>
              )
            })}
          </ul>
          <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500 max-md:hidden">
            Consejo: pulsa <kbd className="rounded border border-slate-200 bg-slate-50 px-1">Ctrl K</kbd> para ir a cualquier pantalla.
          </p>
        </section>

        {seesSales && <section className="rounded-xl border border-slate-200 bg-surface shadow-card shadow-card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold">Últimas ventas</h2>
            <Link to="/creditos/ventas" className="text-xs font-medium text-brand-700 hover:underline max-sm:-my-2 max-sm:py-2.5 max-sm:text-sm">Ver todas</Link>
          </div>
          <ul className="divide-y divide-slate-100">
            {recent.isPending && Array.from({ length: 5 }, (_, i) => (
              <li key={i} className="px-4 py-3"><div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" /></li>
            ))}
            {recent.data?.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-500">Aún no hay ventas registradas.</li>}
            {recent.data?.map((s) => (
              <li key={s.id}>
                <Link to={s.voucher_type === 'C' && s.credit_id ? `/creditos?ver=${s.credit_id}` : `/creditos/ventas?ver=${s.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                  <span className="w-20 shrink-0 text-xs text-slate-500">{fmtDate(s.date)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-slate-800">{s.cus_name}</span>
                    <span className="block text-xs text-slate-500">{VOUCHER[s.voucher_type]} {s.voucher} · {s.store_name}</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{money(s.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>}
      </div>
    </>
  )
}

/** Apartados anclados por el usuario (con el botón del alfiler en el menú o en la barra superior). */
function PinnedSection({ can }: { can: (path: string) => boolean }) {
  const { pins, toggle, move } = usePins()
  const [editing, setEditing] = useState(false) // en celular los botones de mover y quitar salen al tocar «Editar»
  const items = pins.map((path) => ({ path, info: pinInfo(path) })).filter((p) => p.info && can(p.path))
  return (
    <section className="mt-6">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><Pin size={14} className="text-brand-600" /> Anclados</h2>
        {items.length > 0 && <span className="flex items-center gap-3 text-xs text-slate-400">{items.length} de {MAX_PINS}
          <button type="button" className="-my-2 py-2 text-sm font-medium text-brand-700 sm:hidden" aria-pressed={editing} onClick={() => setEditing((e) => !e)}>{editing ? 'Listo' : 'Editar'}</button>
        </span>}
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-sm text-slate-500">
          Ancla los apartados que más usas con el alfiler <Pin size={13} className="inline align-[-2px]" /> del menú lateral o de la barra superior,
          y aparecerán aquí.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {items.map(({ path, info }, i) => {
            const Icon = info!.icon
            return (
              <li key={path} className="group/pin relative flex flex-col">
                <Link to={path}
                  className="flex flex-1 flex-col gap-2 rounded-xl border border-slate-200 bg-surface p-3.5 shadow-card transition hover:border-brand-500 hover:shadow">
                  <span className="grid size-8 place-items-center rounded-md bg-brand-50 text-brand-600"><Icon size={16} /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-800">{info!.label}</span>
                    <span className="block truncate text-xs text-slate-500">{info!.group}</span>
                  </span>
                </Link>
                <span className={`absolute top-2 right-2 flex gap-0.5 opacity-0 transition group-hover/pin:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 max-sm:static max-sm:mt-1.5 max-sm:justify-end max-sm:gap-1.5 max-sm:opacity-100 ${editing ? '' : 'max-sm:hidden'}`}>
                  {i > 0 && <SmallBtn label="Mover a la izquierda" onClick={() => move(path, -1)}><ArrowLeft size={12} /></SmallBtn>}
                  {i < items.length - 1 && <SmallBtn label="Mover a la derecha" onClick={() => move(path, 1)}><ArrowNext size={12} /></SmallBtn>}
                  <SmallBtn label="Quitar de Inicio" onClick={() => toggle(path)}><X size={12} /></SmallBtn>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function SmallBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick}
      className="grid size-6 max-sm:size-9 place-items-center rounded-md border border-slate-200 bg-surface text-slate-500 hover:text-slate-900">{children}</button>
  )
}
