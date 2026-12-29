import {
  BadgePercent, BarChart3, Banknote, CodeXml, Receipt, Boxes, FileText, HandCoins, LayoutDashboard, Package, ShieldCheck, ShoppingCart, Users, Warehouse, type LucideIcon,
} from 'lucide-react'
import { MANAGER_SCREENS, UI } from './permissions'

export interface MenuItem {
  label: string
  path: string
  ready?: boolean // true = ya migrado al sistema nuevo
  ui?: readonly number[] // pantallas (userinterface) que dan permiso de verla; sin ui = todos
  action?: 'add' // formularios de registro: además de «ver» piden «agregar»
}

export interface MenuGroup {
  label: string
  icon: LucideIcon
  items: MenuItem[]
}

/** Mismo menú que el Gnsis original (Ext JS). Los que no tienen `ready` muestran "En construcción". */
export const MENU: MenuGroup[] = [
  { label: 'Inicio', icon: LayoutDashboard, items: [{ label: 'Inicio', path: '/', ready: true }] },
  { label: 'Análisis', icon: BarChart3, items: [{ label: 'Análisis de ventas', path: '/analisis/ventas', ready: true, ui: [UI.analisis] }] },
  {
    label: 'Catálogo',
    icon: Package,
    items: [
      { label: 'Categorías', path: '/catalogo/categorias', ready: true, ui: [UI.categorias] },
      { label: 'Productos', path: '/catalogo/productos', ready: true, ui: [UI.productos] },
      { label: 'Atributos de producto', path: '/catalogo/atributos', ui: [6] },
      { label: 'Fabricantes', path: '/catalogo/fabricantes', ready: true, ui: [UI.fabricantes] },
    ],
  },
  {
    label: 'Compras',
    icon: ShoppingCart,
    items: [
      { label: 'Compras', path: '/compras', ready: true, ui: [UI.compras] },
      { label: 'Stock', path: '/compras/stock', ready: true, ui: [UI.stockCompras] },
      { label: 'Movimientos de stock', path: '/compras/movimientos', ready: true, ui: [UI.movimientos] },
      { label: 'Proveedores', path: '/compras/proveedores', ready: true, ui: [UI.proveedores] },
    ],
  },
  {
    label: 'Créditos',
    icon: HandCoins,
    items: [
      { label: 'Reg. contrato', path: '/creditos/contrato', ready: true, ui: [UI.contrato], action: 'add' },
      { label: 'Reg. venta con boleta', path: '/creditos/venta-boleta', ready: true, ui: [UI.ventaBoleta], action: 'add' },
      { label: 'Reg. venta con factura', path: '/creditos/venta-factura', ready: true, ui: [UI.ventaFactura], action: 'add' },
      { label: 'Créditos', path: '/creditos', ready: true, ui: [UI.creditos] },
      { label: 'Ventas', path: '/creditos/ventas', ready: true, ui: [UI.ventas] },
      { label: 'Evaluación crediticia', path: '/creditos/evaluacion', ready: true, ui: [UI.creditos, UI.contrato] },
    ],
  },
  {
    label: 'Stock',
    icon: Warehouse,
    items: [
      { label: 'Almacenes', path: '/stock/almacenes', ready: true, ui: [UI.stockAlmacenes, 26] },
      { label: 'Tiendas', path: '/stock/tiendas', ready: true, ui: [UI.stockTiendas, 25] },
      { label: 'Monitoreo', path: '/stock/monitoreo', ready: true, ui: [UI.monitoreo] },
      { label: 'Trazabilidad', path: '/stock/trazabilidad', ready: true, ui: [UI.monitoreo, UI.stockCompras, UI.creditos, UI.ventas] },
    ],
  },
  {
    label: 'Cobranzas',
    icon: Banknote,
    items: [
      { label: 'Generar Planillas', path: '/cobranzas/periodos', ready: true, ui: [UI.periodos] },
      { label: 'Procesar pagos', path: '/cobranzas/procesar-pagos', ready: true, ui: [UI.procesarPagos] },
      { label: 'Rep. créditos por cobrar', path: '/cobranzas/reporte', ready: true, ui: [UI.repPorCobrar] },
    ],
  },
  {
    label: 'Base de datos',
    icon: Users,
    items: [
      { label: 'Docentes', path: '/bd/docentes', ready: true, ui: [UI.docentes] },
      { label: 'Ins. educativas', path: '/bd/instituciones', ready: true, ui: [UI.instituciones] },
    ],
  },
  {
    label: 'Emisión electrónica',
    icon: FileText,
    items: [
      { label: 'Comprobantes', path: '/emision/comprobantes', ready: true, ui: [UI.comprobantes, UI.boleta, UI.factura] },
      { label: 'Configuración de emisión', path: '/emision/configuracion', ready: true, ui: [UI.emisionConfig] },
    ],
  },
  {
    label: 'Préstamos',
    icon: Boxes,
    items: [
      { label: 'Préstamos', path: '/prestamos', ready: true, ui: [UI.prestamos] },
      { label: 'Nuevo préstamo', path: '/prestamos/nuevo', ready: true, ui: [UI.prestamos], action: 'add' },
      { label: 'Procesar pagos', path: '/prestamos/procesar', ready: true, ui: [UI.prestamosPagos] },
      { label: 'Gestión de pagos', path: '/prestamos/pagos', ready: true, ui: [UI.prestamosPagos] },
      { label: 'Gestionar deuda', path: '/prestamos/deuda', ready: true, ui: [UI.prestamosDeuda] },
      { label: 'Aplazamiento masivo', path: '/prestamos/aplazamiento', ready: true, ui: [UI.prestamosAplazamiento] },
    ],
  },
  {
    label: 'Administración',
    icon: ShieldCheck,
    items: [
      { label: 'Resumen', path: '/admin', ready: true, ui: MANAGER_SCREENS },
      { label: 'Usuarios', path: '/admin/usuarios', ready: true, ui: [UI.usuarios] },
      { label: 'Roles', path: '/admin/roles', ready: true, ui: [UI.roles] },
      { label: 'Permisos', path: '/admin/permisos', ready: true, ui: [UI.permisos] },
      { label: 'Convenios', path: '/admin/convenios', ready: true, ui: [UI.convenios] },
      { label: 'Registros eliminados', path: '/admin/eliminados', ready: true, ui: [UI.eliminados] },
      { label: 'Importar datos', path: '/admin/importar', ready: true, ui: [UI.importar] },
      { label: 'Tiendas', path: '/admin/tiendas', ready: true, ui: [UI.tiendasAdmin] },
      { label: 'Almacenes', path: '/admin/almacenes', ready: true, ui: [UI.almacenesAdmin] },
      { label: 'Menú de inicio', path: '/admin/menu', ready: true, ui: [UI.menuInicio] },
      { label: 'Fechas especiales', path: '/admin/fechas', ready: true, ui: [UI.menuInicio] },
    ],
  },
  {
    label: 'Comisiones',
    icon: BadgePercent,
    items: [
      { label: 'Reporte de comisiones', path: '/comisiones', ready: true, ui: [UI.comisiones] },
      { label: 'Porcentajes de comisión', path: '/comisiones/porcentajes', ready: true, ui: [UI.comisiones] },
    ],
  },
  {
    label: 'Gastos',
    icon: Receipt,
    items: [
      { label: 'Gastos de oficina', path: '/gastos', ready: true, ui: [UI.gastos] },
      { label: 'Rendiciones', path: '/gastos/rendiciones', ready: true, ui: [UI.gastos, ...MANAGER_SCREENS] },
      { label: 'Caja chica', path: '/gastos/caja-chica', ready: true, ui: [UI.gastos, ...MANAGER_SCREENS] },
      { label: 'Categorías de gasto', path: '/gastos/categorias', ready: true, ui: [UI.gastos] },
    ],
  },
  {
    label: 'Desarrollador',
    icon: CodeXml,
    items: [
      { label: 'Estado de apartados', path: '/desarrollador/apartados', ready: true, ui: [UI.estadoApartados] },
      { label: 'Auditoría', path: '/desarrollador/auditoria', ready: true, ui: [UI.auditoria] },
    ],
  },
]

/** Acciones frecuentes (inicio y buscador rápido Ctrl+K). */
export const QUICK_ACTIONS: { label: string; path: string; hint: string; ui: readonly number[]; action: 'view' | 'add' }[] = [
  { label: 'Registrar contrato', path: '/creditos/contrato', hint: 'Crédito con cronograma y refinanciación', ui: [UI.contrato], action: 'add' },
  { label: 'Venta con boleta', path: '/creditos/venta-boleta', hint: 'Venta al contado', ui: [UI.ventaBoleta], action: 'add' },
  { label: 'Venta con factura', path: '/creditos/venta-factura', hint: 'Venta con RUC, al contado o al crédito', ui: [UI.ventaFactura], action: 'add' },
  { label: 'Registrar compra', path: '/compras/nueva', hint: 'Ingreso de mercadería con series', ui: [UI.compras], action: 'add' },
  { label: 'Movimiento de stock', path: '/compras/movimientos/nuevo', hint: 'Entre almacenes y tiendas', ui: [UI.movimientos], action: 'add' },
  { label: 'Procesar pagos', path: '/cobranzas/procesar-pagos', hint: 'Cuotas cobradas por planilla u oficina', ui: [UI.procesarPagos], action: 'add' },
  { label: 'Registrar gasto', path: '/gastos/nuevo', hint: 'Gasto de oficina de la sede', ui: [UI.gastos], action: 'add' },
]

/** Pantallas que dan acceso a una ruta (la ruta del menú más específica que la contiene). */
export function screensFor(pathname: string): readonly number[] | undefined {
  const quick = QUICK_ACTIONS.find((a) => a.path === pathname)
  if (quick) return quick.ui
  return itemFor(pathname)?.ui
}

/** Apartado del menú al que pertenece una ruta: /compras/nueva → Compras. */
export function itemFor(pathname: string): MenuItem | undefined {
  let best: MenuItem | undefined
  for (const g of MENU) for (const i of g.items) {
    if (i.path === '/') continue
    if ((pathname === i.path || pathname.startsWith(i.path + '/')) && (!best || i.path.length > best.path.length)) best = i
  }
  return best
}

/** Acción que pide una ruta además de «ver»: los formularios de registro necesitan «agregar». */
export function actionFor(pathname: string): 'view' | 'add' {
  const quick = QUICK_ACTIONS.find((a) => a.path === pathname)
  // las acciones que solo llevan a una pantalla de consulta (p. ej. Procesar pagos) se abren con «ver»
  if (quick && !MENU.some((g) => g.items.some((i) => i.path === pathname))) return quick.action
  for (const g of MENU) for (const i of g.items) if (i.path === pathname) return i.action ?? 'view'
  return 'view'
}

/** Título de la página según la ruta (para la pestaña del navegador). */
export function titleFor(pathname: string): string | undefined {
  if (pathname === '/perfil') return 'Mi perfil'
  const quick = QUICK_ACTIONS.find((a) => a.path === pathname)
  if (quick) return quick.label
  for (const g of MENU) for (const i of g.items) if (i.path === pathname) return i.label
  return undefined
}
