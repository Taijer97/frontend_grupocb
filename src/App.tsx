import Profile from './pages/Profile'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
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
import ComingSoon from './pages/ComingSoon'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Manufacturers from './pages/Manufacturers'
import Credits from './pages/Credits'
import CreditReport from './pages/CreditReport'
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
import NewPLoan from './pages/NewPLoan'
import PLoanReceipt from './pages/PLoanReceipt'
import Warehouses from './pages/Warehouses'
import Workcenters from './pages/Workcenters'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="p-8 text-sm text-slate-500">Cargando…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/creditos/:id/reporte" element={<RequireAuth><CreditReport /></RequireAuth>} />
      <Route path="/cobranzas/procesar-pagos/reporte" element={<RequireAuth><ProcessPaymentsReport /></RequireAuth>} />
      <Route path="/prestamos/:id/recibo" element={<RequireAuth><PLoanReceipt /></RequireAuth>} />
      <Route path="/comisiones/:id/constancia" element={<RequireAuth><CommissionSlip /></RequireAuth>} />
      <Route path="/prestamos/procesar/reporte" element={<RequireAuth><ProcessPaymentsReport key="loan" mode="loan" /></RequireAuth>} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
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
        <Route path="bd/docentes" element={<Teachers />} />
        <Route path="bd/instituciones" element={<Workcenters />} />
        <Route path="prestamos" element={<PLoans />} />
        <Route path="prestamos/pagos" element={<PLoanPayments />} />
        <Route path="prestamos/nuevo" element={<NewPLoan />} />
        <Route path="prestamos/procesar" element={<ProcessPayments key="loan" mode="loan" />} />
        <Route path="perfil" element={<Profile />} />
        <Route path="admin" element={<AdminHome />} />
        <Route path="admin/usuarios" element={<AdminUsers />} />
        <Route path="admin/roles" element={<AdminRoles />} />
        <Route path="admin/permisos" element={<AdminPermissions />} />
        <Route path="admin/convenios" element={<AdminAgreements />} />
        <Route path="admin/eliminados" element={<AdminDeleted />} />
        <Route path="*" element={<ComingSoon />} />
      </Route>
    </Routes>
  )
}
