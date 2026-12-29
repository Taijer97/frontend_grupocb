import Profile from './pages/Profile'
import { Activity, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from './lib/api'
import { atMost, hideSplash, preloadImage, splashStep } from './lib/splash'
import { Navigate, Route, Routes, matchPath, useLocation, useNavigationType } from 'react-router-dom'
import Layout from './components/Layout'
import AdminAgreements from './pages/admin/AdminAgreements'
import AdminDeleted from './pages/admin/AdminDeleted'
import AdminHome from './pages/admin/AdminHome'
import AdminPermissions from './pages/admin/AdminPermissions'
import AdminRoles from './pages/admin/AdminRoles'
import AdminUsers from './pages/admin/AdminUsers'
import { useAuth } from './lib/auth'
import Buys from './pages/Buys'
import Categories from './pages/Categories'
import EDocConfig from './pages/EDocConfig'
import EDocPrint from './pages/EDocPrint'
import EDocs from './pages/EDocs'
import ComingSoon from './pages/ComingSoon'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Manufacturers from './pages/Manufacturers'
import Credits from './pages/Credits'
import CreditReport from './pages/CreditReport'
import CreditEvaluationSheet from './pages/CreditEvaluationSheet'
import CreditNoDebtLetter from './pages/CreditNoDebtLetter'
import ExpenseCategories from './pages/ExpenseCategories'
import ExpensePeriods from './pages/ExpensePeriods'
import CreditEvaluation from './pages/CreditEvaluation'
import PettyCash from './pages/PettyCash'
import ExpenseReport from './pages/ExpenseReport'
import Expenses from './pages/Expenses'
import ProcessPaymentsReport from './pages/ProcessPaymentsReport'
import NewBuy from './pages/NewBuy'
import NewContract from './pages/NewContract'
import NewSale from './pages/NewSale'
import ProcessPayments from './pages/ProcessPayments'
import CollectionReport from './pages/CollectionReport'
import DeductionBatches from './pages/DeductionBatches'
import NewTransfer from './pages/NewTransfer'
import Products from './pages/Products'
import StockPage from './pages/StockPage'
import Sales from './pages/Sales'
import SalesAnalytics from './pages/SalesAnalytics'
import StockMonitor from './pages/StockMonitor'
import Traceability from './pages/Traceability'
import AdminImport from './pages/AdminImport'
import AdminMenu from './pages/AdminMenu'
import DevAudit from './pages/DevAudit'
import DevModules from './pages/DevModules'
import AdminOccasions from './pages/AdminOccasions'
import Commissions from './pages/Commissions'
import CommissionRules from './pages/CommissionRules'
import CommissionSlip from './pages/CommissionSlip'
import Stores from './pages/Stores'
import Suppliers from './pages/Suppliers'
import Teachers from './pages/Teachers'
import Transfers from './pages/Transfers'
import PLoans from './pages/PLoans'
import PLoanPayments from './pages/PLoanPayments'
import PLoanDebt from './pages/PLoanDebt'
import PLoanMassDeferral from './pages/PLoanMassDeferral'
import NewPLoan from './pages/NewPLoan'
import PLoanReceipt from './pages/PLoanReceipt'
import Warehouses from './pages/Warehouses'
import Workcenters from './pages/Workcenters'
import ChangeTempPassword from './pages/ChangeTempPassword'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return null // la pantalla de carga (index.html) sigue visible
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (user.must_change_password) return <ChangeTempPassword />
  return children
}

/**
 * Arranque: mientras se verifica la sesión y se traen los datos que pide toda pantalla (tienda activa, avisos),
 * se ve la pantalla de carga con el logo; luego se quita. Nada de esto bloquea más de 6 s.
 */
function Boot() {
  const { user, loading } = useAuth()
  const qc = useQueryClient()
  useEffect(() => {
    if (loading) { splashStep('Verificando tu sesión…', 40); return }
    const tasks: Promise<unknown>[] = [
      document.fonts?.ready ?? Promise.resolve(),
      preloadImage('/grupocb-logo.png'),
      preloadImage('/cb-isotipo.png'),
    ]
    if (user) {
      const first = (user.firstname || '').trim().split(/\s+/)[0]
      splashStep(first ? `Preparando tu espacio, ${first[0]}${first.slice(1).toLowerCase()}…` : 'Preparando tu espacio…', 75)
      tasks.push(
        qc.prefetchQuery({ queryKey: ['auth-store', user.id], queryFn: () => api<{ data: unknown }>('/auth/store').then((r) => r.data), staleTime: Infinity }),
        qc.prefetchQuery({ queryKey: ['notifications'], queryFn: () => api('/notifications'), staleTime: 60_000 }),
      )
    } else {
      splashStep('Abriendo el inicio de sesión…', 80)
    }
    void atMost(Promise.all(tasks), 6000).then(hideSplash)
  }, [loading, user, qc])
  return null
}

/** Reportes para imprimir: ocupan toda la ventana, sin menú ni pestañas. */
const PRINT_PATHS = [
  '/creditos/:id/reporte',
  '/creditos/:id/no-adeudo',
  '/creditos/evaluacion/:id/hoja',
  '/emision/comprobantes/:id/imprimir',
  '/emision/comprobantes/importado/:id/imprimir',
  '/gastos/reporte',
  '/cobranzas/procesar-pagos/reporte',
  '/prestamos/:id/recibo',
  '/comisiones/:id/constancia',
  '/prestamos/procesar/reporte',
]
const PRINT_ROUTES = (
  <>
    <Route path="/creditos/:id/reporte" element={<CreditReport />} />
    <Route path="/creditos/:id/no-adeudo" element={<CreditNoDebtLetter />} />
    <Route path="/creditos/evaluacion/:id/hoja" element={<CreditEvaluationSheet />} />
    <Route path="/emision/comprobantes/:id/imprimir" element={<EDocPrint />} />
    <Route path="/emision/comprobantes/importado/:id/imprimir" element={<EDocPrint external />} />
    <Route path="/gastos/reporte" element={<ExpenseReport />} />
    <Route path="/cobranzas/procesar-pagos/reporte" element={<ProcessPaymentsReport />} />
    <Route path="/prestamos/:id/recibo" element={<PLoanReceipt />} />
    <Route path="/comisiones/:id/constancia" element={<CommissionSlip />} />
    <Route path="/prestamos/procesar/reporte" element={<ProcessPaymentsReport key="loan" mode="loan" />} />
  </>
)

/** Pantallas del sistema: cada una se abre en su pestaña (components/TabBar). */
const PAGES = (
  <>
    <Route index element={<Dashboard />} />
    <Route path="catalogo/productos" element={<Products />} />
    <Route path="catalogo/categorias" element={<Categories />} />
    <Route path="catalogo/fabricantes" element={<Manufacturers />} />
    <Route path="compras" element={<Buys />} />
    <Route path="compras/nueva" element={<NewBuy />} />
    <Route path="compras/stock" element={<StockPage />} />
    <Route path="compras/proveedores" element={<Suppliers />} />
    <Route path="compras/movimientos" element={<Transfers />} />
    <Route path="compras/movimientos/nuevo" element={<NewTransfer />} />
    <Route path="creditos" element={<Credits />} />
    <Route path="creditos/contrato" element={<NewContract />} />
    <Route path="creditos/venta-boleta" element={<NewSale key="T" type="T" />} />
    <Route path="creditos/venta-factura" element={<NewSale key="I" type="I" />} />
    <Route path="creditos/ventas" element={<Sales />} />
    <Route path="analisis/ventas" element={<SalesAnalytics />} />
    <Route path="emision/comprobantes" element={<EDocs />} />
    <Route path="emision/configuracion" element={<EDocConfig />} />
    <Route path="cobranzas/procesar-pagos" element={<ProcessPayments />} />
    <Route path="cobranzas/reporte" element={<CollectionReport />} />
    <Route path="cobranzas/periodos" element={<DeductionBatches />} />
    <Route path="stock/almacenes" element={<Warehouses />} />
    <Route path="stock/tiendas" element={<Stores />} />
    <Route path="stock/monitoreo" element={<StockMonitor />} />
    <Route path="stock/trazabilidad" element={<Traceability />} />
    <Route path="admin/importar" element={<AdminImport />} />
    <Route path="admin/menu" element={<AdminMenu />} />
    <Route path="admin/fechas" element={<AdminOccasions />} />
    <Route path="admin/tiendas" element={<Stores />} />
    <Route path="admin/almacenes" element={<Warehouses />} />
    <Route path="comisiones" element={<Commissions />} />
    <Route path="comisiones/porcentajes" element={<CommissionRules />} />
    <Route path="gastos" element={<Expenses />} />
    <Route path="gastos/nuevo" element={<Expenses key="nuevo" startNew />} />
    <Route path="gastos/categorias" element={<ExpenseCategories />} />
    <Route path="gastos/caja-chica" element={<PettyCash />} />
    <Route path="gastos/rendiciones" element={<ExpensePeriods />} />
    <Route path="creditos/evaluacion" element={<CreditEvaluation />} />
    <Route path="bd/docentes" element={<Teachers />} />
    <Route path="bd/instituciones" element={<Workcenters />} />
    <Route path="prestamos" element={<PLoans />} />
    <Route path="prestamos/pagos" element={<PLoanPayments />} />
    <Route path="prestamos/deuda" element={<PLoanDebt />} />
    <Route path="prestamos/aplazamiento" element={<PLoanMassDeferral />} />
    <Route path="prestamos/nuevo" element={<NewPLoan />} />
    <Route path="prestamos/procesar" element={<ProcessPayments key="loan" mode="loan" />} />
    <Route path="perfil" element={<Profile />} />
    <Route path="admin" element={<AdminHome />} />
    <Route path="admin/usuarios" element={<AdminUsers />} />
    <Route path="admin/roles" element={<AdminRoles />} />
    <Route path="admin/permisos" element={<AdminPermissions />} />
    <Route path="admin/convenios" element={<AdminAgreements />} />
    <Route path="admin/eliminados" element={<AdminDeleted />} />
    <Route path="desarrollador" element={<Navigate to="/desarrollador/apartados" replace />} />
    <Route path="desarrollador/apartados" element={<DevModules />} />
    <Route path="desarrollador/auditoria" element={<DevAudit />} />
    <Route path="*" element={<ComingSoon />} />
  </>
)

/** El marco con las pestañas sigue vivo (oculto) mientras se ve un reporte: al volver, todo está como se dejó. */
function Shell() {
  const location = useLocation()
  const nav = useNavigationType()
  const printing = PRINT_PATHS.some((p) => matchPath(p, location.pathname))
  const [last, setLast] = useState(printing ? null : { location, nav })
  if (!printing && last?.location !== location) setLast({ location, nav })
  return (
    <>
      {last && (
        <Activity mode={printing ? 'hidden' : 'visible'}>
          <Layout location={last.location} nav={last.nav} routes={PAGES} />
        </Activity>
      )}
      {printing && <Routes>{PRINT_ROUTES}</Routes>}
    </>
  )
}

export default function App() {
  return (
    <>
      <Boot />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<RequireAuth><Shell /></RequireAuth>} />
      </Routes>
    </>
  )
}
