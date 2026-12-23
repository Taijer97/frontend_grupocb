import { itemFor } from './menu'

/** Nombres legibles de tablas y campos en el detalle de la auditoría. */
const TABLES: Record<string, string> = {
  employee: 'Usuario', access: 'Acceso a tienda', profile: 'Rol', permission: 'Permiso', customer: 'Docente / cliente', credit: 'Crédito', installment: 'Cuota',
  payment: 'Pago', contract: 'Contrato', sale: 'Venta', saledetail: 'Detalle de venta', buy: 'Compra', buydetail: 'Detalle de compra', product: 'Producto',
  category: 'Categoría', manufacturer: 'Fabricante', supplier: 'Proveedor', stock: 'Stock', stockmvt: 'Movimiento de stock', stocktransference: 'Traslado',
  stocktransferencedetail: 'Detalle del traslado', inv_unit: 'Unidad con serie', inv_unit_identifier: 'Serie / IMEI', inv_unit_transfer: 'Traslado de unidad',
  store: 'Tienda', warehouse: 'Almacén', org_location: 'Ubicación', workcenter: 'Ins. educativa', agreement: 'Convenio', discount: 'Descuento',
  deletion_request: 'Solicitud de eliminación', pfin_deduction_batch: 'Planilla', ploan: 'Préstamo', ploan_installment: 'Cuota de préstamo', ploan_payment: 'Pago de préstamo',
  expense: 'Gasto', expense_category: 'Categoría de gasto', expense_period: 'Rendición', petty_cash: 'Caja chica', petty_cash_move: 'Movimiento de caja chica',
  petty_cash_count: 'Arqueo', commission_rule: 'Porcentaje de comisión', user_preference: 'Configuración del sistema', credit_evaluation: 'Evaluación crediticia',
}
const FIELDS: Record<string, string> = {
  name: 'Nombre', firstname: 'Nombres', lastpatname: 'Apellido paterno', lastmatname: 'Apellido materno', fullname: 'Nombre completo', nickname: 'Usuario', email: 'Correo',
  idn: 'DNI / RUC', passwd: 'Contraseña', active: 'Activo', phone_mobile: 'Celular', address: 'Dirección', city: 'Ciudad', price: 'Precio', cost: 'Costo', quantity: 'Cantidad',
  amount: 'Monto', total: 'Total', subtotal: 'Subtotal', tax: 'IGV', balance: 'Saldo', status: 'Estado', state: 'Estado', note: 'Nota', reason: 'Motivo', description: 'Descripción', detail: 'Detalle',
  date: 'Fecha', id_store: 'N.º de tienda', id_employee: 'N.º de usuario', id_customer: 'N.º de cliente', id_product: 'N.º de producto', id_credit: 'N.º de crédito', id_sale: 'N.º de venta',
  id_buy: 'N.º de compra', id_supplier: 'N.º de proveedor', id_profile: 'N.º de rol', id_agreement: 'N.º de convenio', id_userinterface: 'N.º de pantalla', id_category: 'N.º de categoría',
  view: 'Ver', add: 'Agregar', edit: 'Editar', delete: 'Eliminar', is_default: 'Por defecto', deposit_account: 'Cuenta de depósito',
  add_by: 'Registrado por', upd_by: 'Modificado por', hidden: 'Apartados ocultos', labels: 'Nombres cambiados', order: 'Orden', fund: 'Fondo', rate: 'Porcentaje', valid_from: 'Vigente desde',
}
export const tableLabel = (t: string) => TABLES[t] ?? t.replace(/_/g, ' ')
export const fieldLabel = (f: string) => FIELDS[f] ?? (f.startsWith('/') ? itemFor(f)?.label : undefined) ?? f.replace(/_/g, ' ')
/** `field` con forma de ruta: es el estado de un apartado (su aviso, o nada si funciona). */
export const showValue = (v: unknown, field = '') => (field.startsWith('/') ? (v === null ? 'En funcionamiento' : `En desarrollo${v ? `: ${String(v)}` : ''}`)
  : v === null || v === undefined || v === '' ? '—' : v === true ? 'Sí' : v === false ? 'No' : String(v))
