import { useAuth } from './auth'
import type { PermAction, User } from './types'

/** Ids de pantalla (tabla userinterface), los mismos que el sistema anterior y que app/permissions.py. */
export const UI = {
  categorias: 4, productos: 5, fabricantes: 7,
  compras: 9, stockCompras: 10, proveedores: 11, movimientos: 37,
  analisis: 65, ventas: 13, creditos: 14, contrato: 33, ventaBoleta: 31, ventaFactura: 32,
  docentes: 16, instituciones: 17,
  eliminados: 30, usuarios: 21, roles: 27, permisos: 29, convenios: 34,
  procesarPagos: 24, repPorCobrar: 23, periodos: 39,
  stockAlmacenes: 35, stockTiendas: 36, monitoreo: 38,
  boleta: 19, factura: 41, comprobantes: 43, emisionConfig: 51, prestamos: 48, prestamosPagos: 49, prestamosDeuda: 52, prestamosAplazamiento: 53,
  importar: 40, menuInicio: 2, tiendasAdmin: 25, almacenesAdmin: 26, comisiones: 60, gastos: 61, estadoApartados: 63, auditoria: 64,
} as const

/** Gerente (aprueba rendiciones de gastos): quien tiene acceso a Administración; igual que ADMIN_SCREENS de app/permissions.py. */
export const MANAGER_SCREENS = [UI.usuarios, UI.roles, UI.permisos, UI.convenios, UI.eliminados]


/** Apartado Desarrollador: solo de ese rol. */
const DEV_SCREENS: readonly number[] = [UI.estadoApartados, UI.auditoria]

/** ¿El usuario puede hacer `action` en alguna de las pantallas? Sin pantallas = libre. El Desarrollador puede todo; el Administrador, todo menos ese apartado. */
export function can(user: User | null, screens: readonly number[] | undefined, action: PermAction = 'view'): boolean {
  if (!screens || screens.length === 0) return true
  if (!user) return false
  const p = user.permissions
  if (!p) return false
  if (p.is_dev) return true
  if (p.is_admin) return screens.some((s) => !DEV_SCREENS.includes(s))
  return screens.some((s) => p.screens[String(s)]?.includes(action))
}

export function useCan() {
  const { user } = useAuth()
  return (screens: readonly number[] | undefined, action: PermAction = 'view') => can(user, screens, action)
}

/** ¿El usuario puede abrir algo que pide `action`? Sin «ver» no se abre nada. */
export function useCanOpen() {
  const can = useCan()
  return (screens: readonly number[] | undefined, action: PermAction = 'view') => can(screens) && can(screens, action)
}
