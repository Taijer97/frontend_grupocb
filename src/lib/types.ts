import type { EDocStatus } from './edocs'

export interface ApiResponse<T> {
  success: boolean
  data: T
}

export interface ApiList<T> {
  success: boolean
  data: T[]
  total: number
}

export type PermAction = 'view' | 'add' | 'edit' | 'delete'

export interface UserPerms {
  is_admin: boolean // Administrador o Desarrollador
  is_dev?: boolean
  roles: string[]
  screens: Record<string, PermAction[]> // id de pantalla (userinterface) → acciones permitidas
}

export interface User {
  id: number
  username: string
  email: string
  firstname: string
  lastname: string
  fullname: string
  permissions: UserPerms
  /** Entró con una contraseña provisional: debe cambiarla antes de usar el sistema. */
  must_change_password?: boolean
}

export interface Category {
  id: number
  parent_id: number | null
  name: string
  description: string | null
  position: number
  active: boolean
}

export interface CategoryNode extends Category {
  product_count: number
  children: CategoryNode[]
}

export interface Manufacturer {
  id: number
  name: string
  active: boolean
}

export interface ProductInput {
  category_id: number | null
  manufacturer_id: number | null
  type: 'G' | 'S'
  tracking_type: 'NONE' | 'UNIT'
  code: string
  ean13: string
  upc: string
  unspsc: string | null
  name: string
  name2: string
  model: string
  description: string
  active: boolean
}

export interface Product extends Omit<ProductInput, 'model' | 'type' | 'category_id' | 'manufacturer_id'> {
  id: number
  stock?: number | null // solo con ?in_stock_at=
  category_id: number
  manufacturer_id: number
  type: 'G' | 'S' | null
  model: string | null
  unit_tracking_template_id: number | null
  category_name: string | null
  manufacturer_name: string | null
  add_time: string
  upd_time: string
}

export interface Location {
  id: number
  code: string
  name: string
  type_code: 'WAREHOUSE' | 'STORE'
  warehouse_id: number | null
  store_id: number | null
}

export interface Currency {
  id: number
  name: string
  iso_code: string
  sign: string
}

export interface Ubigeo {
  id: number
  region: string
  province: string
  district: string
  label: string
}

export interface TrackingTemplate {
  id: number
  code: string
  name: string
  lines: { id: number; field_label: string; is_required: boolean }[]
}

export interface SupplierInput {
  ubigeo_id: number | null
  name: string
  idn: string
  city: string
  address: string | null
  phone: string | null
  phonemobile: string | null
  email: string | null
  web: string | null
  other: string | null
  active: boolean
}

export interface Supplier extends Omit<SupplierInput, 'ubigeo_id' | 'active'> {
  id: number
  ubigeo_id: number
  ubigeo: Ubigeo | null
  active: boolean | null
}

export interface BuySummary {
  id: number
  type: 'STANDARD' | 'REVERSAL'
  status: 'POSTED' | 'REVERSED'
  date: string
  location_id: number
  location_name: string
  supplier_id: number
  supplier_name: string
  voucher_type: 'I' | 'T'
  voucher_series: number | null
  voucher_num: number | null
  currency_sign: string
  conversionrate: string
  buypricetaxed: boolean
  tax_free: boolean
  amount: string | null
  subtotal: string | null
  tax: string | null
  total: string
  note: string | null
  reverses_id: number | null
  reversal_reason: string | null
  add_time: string
  add_by: string | null
  state: 'POSTED' | 'REVERSED' | 'REVERSAL'
  supplier_idn: string | null
  number: string
  currency_id: number | null
  tax_mode: 'TAXED' | 'UNTAXED' | 'FREE'
}

export interface BuyLine {
  id: number
  product_id: number
  product_code: string
  description: string | null
  quantity: number
  buyprice: string | null
  amount: string | null
  subtotal: string | null
  tax: string | null
  total: string | null
  units: { id: number; identifiers: Record<string, string>; sold: boolean; deleted: boolean }[]
}

export interface Buy extends BuySummary {
  remission_guides: string | null
  remission_guidec: string | null
  lines: BuyLine[]
  pending_deletion: DeletionPending | null
}

export interface StockRow {
  id: number
  location_id: number
  location_name: string
  product_id: number
  product_code: string
  product_name: string
  tracking_type: string
  quantity: number
  cost: string
  price: string
  /** Series/IMEI que coinciden con la búsqueda por serie */
  serials?: string[]
}

export interface TransferSummary {
  id: number
  date: string | null
  from_location_id: number
  from_location_name: string
  to_location_id: number
  to_location_name: string
  note: string | null
  add_time: string
  add_by: string | null
  items?: number
  units?: number
  /** «2 × LAPTOP»; en la lista, solo los primeros. */
  products?: string[]
}

export interface Transfer extends TransferSummary {
  lines: { id: number; product_id: number; product_code: string; product_name: string; quantity: number; units: Record<string, string>[] }[]
}

export interface AvailableUnit {
  id: number
  product_id: number
  identifiers: Record<string, string>
}

export interface Named { id: number; name: string; shortname: string | null; collection_format?: string | null }

export type CreditStatus = 'PENDING' | 'PAID' | 'REFINANCED'

export type EmissionState = 'SIN_EMITIR' | 'PARCIAL' | 'POR_CONFIRMAR' | 'EMITIDO'
export interface CreditSummary {
  id: number
  date: string
  contract: string
  voucherpack: string | null
  store_name: string
  customer_id: number
  cus_name: string
  cus_idn: string | null
  cus_codmod: string | null
  paymentmethod: string | null
  agreement: string | null
  amount: string
  num_installments: number | null
  installment_amount: string | null
  downpayment: string
  paid_amount: string
  discounted_amount: string
  debt: string
  overdue_count: number
  status: CreditStatus
  /** Marca «Pagado?» del sistema anterior */
  paid: boolean
  salesman: string | null
  add_time: string | null
  /** Comprobante electrónico de sus productos; null = no se controla */
  emission: EmissionState | null
  add_by: string | null
  /** Préstamos personales vigentes del mismo socio */
  ploan_count: number
  ploan_debt: string
  ploan_overdue: number
}

export interface CustomerLoanBrief { id: number; code: string | null; status: string | null; debt: string; overdue: number; next_due: string | null }

export interface SaleLine {
  product_code: string
  description: string | null
  quantity: number | null
  price: string | null
  total: string | null
  refinanced_credit_id: number | null
  emission: EmissionState | null
  edocs: string[]
  units: Record<string, string>[]
}

export interface Installment {
  id: number
  num: number
  date: string
  amount: string
  additional: boolean
  closed: boolean
  paid_amount: string
  discounted_amount?: string
  debt: string
  overdue: boolean
}

export interface CreditPayment {
  id: number
  date: string
  amount: string
  installment_num: number | null
  method: string | null
  note: string | null
  add_by: string | null
}

export interface Credit extends CreditSummary {
  paymentmethod_id: number
  agreement_id: number | null
  /** Fecha de inicio alternativa; no mueve el cronograma */
  as_date: string | null
  downpayment: string
  payment_frequency: string | null
  cus_address: string | null
  cus_phone: string | null
  cus_cellphone?: string | null
  cus_email?: string | null
  cus_condition?: string | null
  cus_appointment_code?: string | null
  workcenter: string | null
  note: string | null
  add_time: string
  add_by: string | null
  refinanced_into: number | null
  refinances: number[]
  pending_deletion: DeletionPending | null
  sale_id: number | null
  lines: SaleLine[]
  installments: Installment[]
  payments: CreditPayment[]
  ploans: CustomerLoanBrief[]
}

export interface SaleSummary {
  id: number
  date: string
  voucher_type: 'C' | 'T' | 'I'
  voucher: string
  store_name: string
  cus_name: string
  cus_idn: string | null
  paymentmethod: string | null
  total: string
  credit_id: number | null
  add_by: string | null
  number: string
  subtotal: string
  charge: string
  discount: string
  paid_amount: string
  salesman: string | null
  add_time: string | null
  edoc_id: number | null
  edoc_status: EDocStatus | null
  edoc_voided: boolean // anulado con nota de crédito o dado de baja
  due_amount: string; due_date: string | null // factura al crédito: lo que falta cobrar y cuándo vence lo más antiguo
}

export interface Sale extends SaleSummary {
  store_id: number
  cus_address: string | null
  note: string | null
  lines: SaleLine[]
  installments: { id: number; num: number; date: string; amount: string; paid_date: string | null; paid_by: string | null; paid_method: string | null }[]
}

// ---------- Registro de contrato ----------
export interface Customer {
  id: number
  name: string
  dni: string | null
  codmod: string | null
  condition: string | null
  agreement_id: number | null
  agreement: string | null
  workcenter: string | null
  address: string | null
  phone: string | null
}

export interface Refinanceable {
  id: number
  contract: string
  agreement: string | null
  date: string
  amount: string
  debt: string
  description: string
  /** Cuota mensual pactada del crédito */
  installment_amount?: string | null
  next_installment_date: string | null
  next_installment_debt: string | null
}

export interface PendingInstallment {
  id: number  // las cuotas de préstamos personales van en negativo
  kind: 'credit' | 'loan'
  credit_id: number
  num: number
  num_installments: number
  additional: boolean
  date: string
  year: number
  month: number
  contract: string
  customer_id: number
  customer: string
  dni: string | null
  codmod: string | null
  store_name: string
  agreement: string | null
  paymentmethod: string | null
  amount: string
  paid_amount: string
  discounted_amount: string
  pending: string
  previous_debt: string
}

export interface PendingList {
  data: PendingInstallment[]
  summary: { count: number; customers: number; amount: string; pending: string }
  truncated: boolean
}

export interface ProcessResult {
  processed: number
  payments: number
  payment_amount: string
  discount_amount: string
  closed: number
  carried_over: number
  carried_amount: string
  credits_paid: number
  loans_paid: number
  lines: ProcessLine[]
}

export interface ProcessLine {
  installment_id: number
  kind: 'credit' | 'loan'
  credit_id: number
  contract: string
  customer_id: number
  customer: string
  codmod: string | null
  dni: string | null
  agreement: string | null
  num: number
  additional: boolean
  due: string
  amount: string
  pending_before: string
  payment: string
  discount: string
  shortfall: string
  outcome: 'paid' | 'carried' | 'open'
  carried_to: { num: number; date: string; amount: string; new: boolean; total: string }[]
  credit_paid: boolean
  date: string
  note: string | null
}

export interface DeductionBatch {
  id: number
  year: number
  month: number
  agreement_id: number
  agreement: string
  agreement_name: string
  paymentmethod_id: number
  paymentmethod: string
  credit_customer_count: number
  credit_amount: string
  loan_customer_count: number
  loan_amount: string
  total_customer_count: number
  total_amount: string
  includes_loan_deductions: boolean
  closed: boolean
  version: number
  created_at: string | null
  updated_at: string | null
}

export interface DeductionLine {
  customer_id: number
  codmod: string | null
  dni: string | null
  customer: string
  credits: string[]
  installments: number
  amount: string
  loans?: string[]
  credit_amount?: string
  loan_amount?: string
}

export type UgelLineStatus = 'ok' | 'partial_debt' | 'excess' | 'not_found' | 'no_debt'

export interface UgelImport {
  year: number
  month: number
  report_date: string | null
  entity: string | null
  discountcode: string | null
  agreements: string[]
  file_count: number
  file_total: string
  declared_count: number | null
  allocated_total: string
  excess_total: string
  lines: { codmod: string; name: string; amount: string; customer_id: number | null; customer: string | null; allocated: string; excess: string; status: UgelLineStatus }[]
  missing: { customer_id: number; customer: string; codmod: string | null; agreement: string | null; pending: string }[]
  rows: PendingInstallment[]
  suggested: Record<string, string>
}

// ---------- Stock › Almacenes, Tiendas y Monitoreo ----------
export interface LocationStats {
  location_id: number | null
  products: number
  units: number
}

export interface WarehouseAdmin extends LocationStats {
  id: number
  name: string
  active: boolean
}

export interface StoreEstablishment {
  id: number
  legal_entity_name: string | null
  registration_number: string | null
  establishment_number: string | null
  establishment_name: string | null
  establishment_city: string | null
}

export interface StoreAdmin extends LocationStats {
  id: number
  name: string
  city: string
  address: string
  phone: string | null
  active: boolean
  ubigeo: Ubigeo | null
  establishments: StoreEstablishment[]
}

export interface MonitorLocation {
  key: string
  type: 'W' | 'S'
  id: number
  name: string
}

export interface MonitorRow {
  product_id: number
  name: string
  code: string
  tracking_type: string
  input: number
  output: number
  stock: number
  ok: boolean
  quantities: Record<string, number>
}

export interface MonitorOverview {
  locations: MonitorLocation[]
  rows: MonitorRow[]
}

export interface FlowMove {
  id: number
  date: string | null
  kind: 'BUY' | 'TRANSFER' | 'SALE' | 'OTHER'
  quantity: number
  location: string
  reference: string | null
  parent_id: number | null
  credit_id: number | null
}

export interface ProductFlow {
  product_id: number
  name: string
  tracking_type: string
  locations: MonitorLocation[]
  rows: FlowMove[]
  totals: Record<string, number>
  stock: Record<string, number>
}

export interface StockUnit {
  id: number
  location: string
  identifiers: Record<string, string>
}

// ---------- Base de datos › Docentes e Instituciones educativas ----------
export interface Workcenter {
  id: number
  agreement_id: number | null
  agreement: string | null
  name: string
  address: string | null
  reference: string | null
  ubigeo: Ubigeo | null
  teachers: number
}

export interface TeacherRow {
  id: number
  fullname: string
  dni: string | null
  codmod: string | null
  agreement: string | null
  workcenter: string | null
  condition: 'A' | 'C' | 'U' | null
  sex: 'M' | 'F' | 'U'
  income: string | null
  netincome: string | null
  creditlimit: string | null
  credits: number
  is_customer: boolean
}

export interface TeacherCredit {
  id: number
  date: string
  number: string
  agreement: string | null
  amount: string
  debt: string
}

export interface Teacher {
  id: number
  dni: string | null
  lastpatname: string
  lastmatname: string
  firstname: string
  fullname: string
  sex: 'M' | 'F' | 'U'
  birthday: string | null
  ubigeo: Ubigeo | null
  address: string | null
  phone: string | null
  phonemobile: string | null
  email: string | null
  workcenter: Workcenter | null
  cw_appointment: string | null
  ca_income: string | null
  ca_netincome: string | null
  ca_creditlimit: string | null
  ca_conditioncode: 'A' | 'C' | 'U' | null
  agreement_id: number | null
  agreement: string | null
  collection_format: string | null
  ca_modularcode: string | null
  ca_appointmentcode: string | null
  ca_codofin: string | null
  ca_cip: string | null
  note: string | null
  is_customer: boolean
  type: string
  credits: TeacherCredit[]
  add_by: string | null
  add_time: string | null
  upd_by: string | null
  upd_time: string | null
}

// ---------- Administración ----------
export interface AdminSummary {
  users_total: number
  users_active: number
  users_without_role: number
  roles: { id: number; name: string; count: number }[]
  agreements_active: number
  agreements_incomplete: number
  deleted_credits: number
  deleted_sales: number
  reversed_buys: number
  pending_deletions: number
}

export interface AccessRow {
  id?: number | null
  store_id: number
  store?: string | null
  profile_id: number
  profile?: string | null
  is_default: boolean
  active: boolean
}

export interface AdminUserRow {
  id: number
  fullname: string
  nickname: string | null
  email: string
  idn: string | null
  phone_mobile: string | null
  active: boolean
  roles: string[]
  stores: string[]
  add_time: string | null
}

export interface AdminUser extends AdminUserRow {
  firstname: string
  lastpatname: string
  lastmatname: string
  city: string
  address: string
  ubigeo_id: number
  access: AccessRow[]
  /** Contraseña provisional pendiente de cambiar (quién la puso, cuándo y hasta cuándo vale). */
  temp_password: { by: string; at: string; expires: string } | null
}

export interface AdminUserInput {
  firstname: string
  lastpatname: string
  lastmatname: string
  nickname: string | null
  email: string
  idn: string | null
  phone_mobile: string | null
  city: string
  address: string
  ubigeo_id: number | null
  active: boolean
  password?: string
}

export interface Role { id: number; name: string; users: number; is_admin: boolean; assignable: boolean }
export interface Screen { id: number; parent_id: number | null; name: string; position: number; own_row?: string | null }
export interface PermRow { ui_id: number; view: boolean; add: boolean; edit: boolean; delete: boolean }

export interface AgreementAdmin {
  id: number
  type: string
  name: string
  shortname: string
  companycode: string
  discountcode: string
  discountday: number
  collection_format: string
  start_date: string | null
  end_date: string | null
  active: boolean
  incomplete: boolean
}

export interface DeletedRecord {
  kind: 'credit' | 'sale' | 'buy'
  id: number
  document: string
  date: string
  party: string | null
  amount: string
  by: string | null
  at: string | null
  reason: string | null
}

/** Solicitud de eliminar un contrato o anular una compra, pendiente de aprobación. */
export interface DeletionPending {
  id: number
  reason: string
  requested_by_name: string | null
  requested_at: string
}

export type DeletionStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface DeletionRequest extends DeletionPending {
  entity_type: 'credit' | 'buy' | 'ploan'
  entity_id: number
  document: string
  party: string | null
  amount: string
  entity_date: string | null
  status: DeletionStatus
  decided_by_name: string | null
  decided_at: string | null
  decision_note: string | null
}
