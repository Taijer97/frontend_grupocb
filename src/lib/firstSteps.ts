/** Primeros pasos: tareas de cada rol, su avance (guardado en el servidor por usuario) y la guía que está corriendo. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import type { GuideStep } from '../components/Guide'
import { api } from './api'
import { useAuth } from './auth'
import { screensFor } from './menu'
import { useMenuConfig, useModules } from './menuConfig'
import { useCanOpen, UI } from './permissions'
import type { PermAction } from './types'

export interface Task {
  id: string // se guarda en el servidor: no cambiarlo
  label: string
  hint: string
  path: string
  ui?: readonly number[] // si falta, las pantallas de la ruta
  action?: PermAction
  steps: GuideStep[]
}

const send = (what: string): GuideStep => ({ target: 'enviar', title: 'Registrar',
  text: `A la izquierda te avisa qué falta. Con todo completo se activa el botón, y antes de guardar ${what} te pide confirmar.` })

const TASKS: Task[] = [
  { id: 'docente', label: 'Buscar un docente', hint: 'Su ficha y sus datos', path: '/bd/docentes', steps: [
    { target: 'docente-buscar', title: 'Búscalo primero', text: 'Escribe su nombre, DNI o código modular. Así evitas registrar dos veces a la misma persona.' },
    { target: 'docente-lista', title: 'Abre su ficha', text: 'Pulsa una fila para ver sus datos personales, laborales y de convenio.' },
    { target: 'docente-nuevo', title: 'Si no está', text: 'Regístralo con «Nuevo docente». Después ya podrás elegirlo en un contrato.' },
  ] },
  { id: 'evaluacion', label: 'Evaluar un crédito', hint: 'Cuánta cuota puede pagar', path: '/creditos/evaluacion', steps: [
    { target: 'eval-dni', title: 'DNI del socio', text: 'Escribe los 8 dígitos y pulsa «Buscar» para ver los créditos que ya tiene.' },
    { target: 'eval-boleta', title: 'Su boleta de pago', text: 'Sube la imagen del QR o el PDF de la boleta. Desde el celular también puedes usar la cámara.' },
    { target: 'eval-resultado', title: 'El resultado', text: 'Aquí saldrá cuánto le queda disponible para una cuota, con un simulador. Al final puedes guardar la evaluación.' },
  ] },
  { id: 'contrato', label: 'Registrar un contrato', hint: 'Crédito con cronograma', path: '/creditos/contrato', ui: [UI.contrato], action: 'add', steps: [
    { target: 'contrato-datos', title: 'Datos del contrato', text: 'Elige la tienda y escribe la serie y el número del contrato. Revisa la fecha y el vendedor.' },
    { target: 'contrato-socio', title: 'El socio', text: 'Búscalo por nombre o DNI. Si tiene créditos con saldo, aparecerá «Refinanciación» para incluirlos.' },
    { target: 'contrato-productos', title: 'Los productos', text: 'Se buscan después de elegir la tienda, porque salen de su stock. Pon cantidad y precio de cada uno.' },
    { target: 'contrato-cuotas', title: 'Las cuotas', text: 'Escribe la cuota inicial y elige el número de cuotas o cuánto pagará al mes. El cronograma se calcula solo y puedes ajustarlo.' },
    send('el contrato'),
  ] },
  { id: 'boleta', label: 'Vender con boleta', hint: 'Venta al contado', path: '/creditos/venta-boleta', ui: [UI.ventaBoleta], action: 'add', steps: [
    { target: 'venta-datos', title: 'El comprobante', text: 'Elige la tienda y escribe la serie y el número de la boleta. Revisa la fecha y la forma de pago.' },
    { target: 'venta-cliente', title: 'El cliente', text: 'Escribe su nombre. Si es socio, búscalo y sus datos se llenan solos.' },
    { target: 'venta-productos', title: 'Los productos', text: 'Agrégalos después de elegir la tienda, con su cantidad y precio. Los precios incluyen IGV.' },
    send('la boleta'),
  ] },
  { id: 'compra', label: 'Registrar una compra', hint: 'Ingreso de mercadería', path: '/compras/nueva', ui: [UI.compras], action: 'add', steps: [
    { target: 'compra-datos', title: 'Datos de la compra', text: 'Elige a qué almacén o tienda ingresa, el proveedor y su comprobante. Fíjate si los precios incluyen IGV.' },
    { target: 'compra-productos', title: 'Los productos', text: 'Agrégalos con su cantidad y precio. Los que llevan serie o IMEI te la piden por cada unidad.' },
    send('la compra'),
  ] },
  { id: 'movimiento', label: 'Mover stock', hint: 'Entre almacenes y tiendas', path: '/compras/movimientos/nuevo', ui: [UI.movimientos], action: 'add', steps: [
    { target: 'mov-datos', title: 'De dónde a dónde', text: 'Elige el origen (un almacén o una de tus tiendas) y el destino. Si te equivocas de origen, cámbialo antes de agregar los productos.' },
    { target: 'mov-productos', title: 'Qué se mueve', text: 'Agrega los productos y la cantidad. Verás cuántos hay en el origen.' },
    send('el movimiento'),
  ] },
  { id: 'cobros', label: 'Procesar pagos', hint: 'Cuotas cobradas del mes', path: '/cobranzas/procesar-pagos', ui: [UI.procesarPagos], action: 'add', steps: [
    { target: 'filtros-cobro', title: 'Qué cuotas ver', text: 'Elige el mes, el convenio y la forma de pago. También puedes buscar a un solo socio.' },
    { target: 'cobros-lista', title: 'Marca lo cobrado', text: 'Marca cada cuota y corrige el monto si pagó menos. Si queda saldo y dejas «Cerrar» marcado, ese saldo pasa a una cuota adicional.' },
    { target: 'cobros-acciones', title: 'Varias a la vez', text: 'Estos botones ponen el mismo monto o la misma fecha a todas las cuotas marcadas.' },
    send('los pagos'),
  ] },
  { id: 'por-cobrar', label: 'Ver lo que falta cobrar', hint: 'Reporte del mes en Excel', path: '/cobranzas/reporte', steps: [
    { target: 'filtros-cobro', title: 'Elige el mes', text: 'Filtra por convenio, forma de pago o tienda.' },
    { target: 'reporte-totales', title: 'Los totales', text: 'Cuántos socios y cuotas hay, lo que falta cobrar y la deuda vencida de meses anteriores.' },
    { target: 'reporte-excel', title: 'Llévatelo a Excel', text: 'Descarga la lista completa con los filtros que elegiste.' },
  ] },
  { id: 'planilla', label: 'Generar una planilla', hint: 'Descuento por convenio', path: '/cobranzas/periodos', action: 'add', steps: [
    { target: 'planilla-nueva', title: 'Generar planilla', text: 'Reúne las cuotas del mes de un convenio para pedir que se descuenten. Aquí eliges el mes y el convenio.' },
    { target: 'planilla-lista', title: 'Las ya generadas', text: 'Pulsa una para ver su detalle, o descárgala en TXT o Excel con los botones de la derecha.' },
  ] },
  { id: 'rastrear', label: 'Rastrear un equipo', hint: 'Por serie o IMEI', path: '/stock/trazabilidad', steps: [
    { target: 'rastreo', title: 'Serie o IMEI', text: 'Escribe o escanea al menos 3 caracteres. Verás cuándo se compró el equipo, por dónde pasó y a quién se vendió.' },
  ] },
  { id: 'gasto', label: 'Registrar un gasto', hint: 'Gastos de la sede', path: '/gastos', action: 'add', steps: [
    { target: 'gasto-nuevo', title: 'Registrar gasto', text: 'Anota la fecha, la categoría, el monto y el comprobante. El formulario dice si sale de la caja chica o si se reembolsa. Un gasto no se borra: si te equivocas, se anula con su motivo.' },
    { target: 'gasto-total', title: 'Cuánto se gastó', text: 'El total cambia con el mes, el año y los filtros que elijas arriba.' },
    { target: 'gasto-rendir', title: 'Recuperar el dinero', text: 'Si tu sede trabaja con reembolso, en «Rendiciones» envías los gastos del mes al gerente. Si trabaja con caja chica, en «Caja chica» ves lo que queda y pides la reposición.' },
  ] },
  { id: 'usuario', label: 'Crear un usuario', hint: 'Quién entra al sistema', path: '/admin/usuarios', action: 'add', steps: [
    { target: 'usuario-buscar', title: 'Mira si ya existe', text: 'Busca por nombre, usuario o DNI. Con los filtros también ves a los inactivos.' },
    { target: 'usuario-nuevo', title: 'Nuevo usuario', text: 'Llena sus datos y luego dale acceso: en qué tienda trabaja y con qué rol. Sin rol no podrá usar las pantallas.' },
  ] },
  { id: 'permisos', label: 'Revisar permisos', hint: 'Qué puede hacer cada rol', path: '/admin/permisos', steps: [
    { target: 'permisos-rol', title: 'Elige el rol', text: 'Los permisos se dan al rol, no a la persona: un cambio vale para todos los que lo tienen.' },
    { target: 'permisos-tabla', title: 'Marca lo que puede hacer', text: 'Por cada pantalla: ver, agregar, editar o eliminar. Nada cambia hasta que pulses «Guardar permisos».' },
  ] },
  { id: 'eliminados', label: 'Decidir eliminaciones', hint: 'Solicitudes pendientes', path: '/admin/eliminados', steps: [
    { target: 'elim-pestanas', title: 'Pendientes e historial', text: 'Nadie elimina un contrato o anula una compra directamente: lo solicita, y aquí se decide.' },
    { target: 'elim-lista', title: 'Las solicitudes', text: 'Revisa el documento y el motivo antes de aprobar o rechazar.' },
  ] },
]

/** Qué se enseña a cada rol, en orden. Si alguien tiene varios, vale el primero de esta lista. */
const BY_ROLE: [role: string, tasks: string[]][] = [
  ['Desarrollador', ['usuario', 'permisos', 'eliminados', 'planilla', 'cobros']],
  ['Administrador', ['usuario', 'permisos', 'eliminados', 'planilla', 'cobros']],
  ['Adm. General', ['planilla', 'cobros', 'por-cobrar', 'eliminados', 'usuario']],
  ['Adm. Sucursal', ['evaluacion', 'contrato', 'movimiento', 'por-cobrar', 'gasto']],
  ['Vendedor de campo', ['docente', 'evaluacion', 'contrato', 'boleta', 'gasto']],
]
const MAX_TASKS = 5

/** Tareas del usuario: las de su rol que sus permisos le dejan hacer; con otro rol, las primeras que pueda. */
export function useTasks(): Task[] {
  const { user } = useAuth()
  const can = useCanOpen()
  const hidden = useMenuConfig().hidden
  const { blocked } = useModules()
  const roles = user?.permissions?.roles ?? []
  const own = BY_ROLE.find(([r]) => roles.includes(r))?.[1]
  const list = own ? own.map((id) => TASKS.find((t) => t.id === id)!) : TASKS
  return list.filter((t) => !hidden.includes(t.path) && !blocked(t.path) && can(t.ui ?? screensFor(t.path), t.action)).slice(0, MAX_TASKS)
}

export interface StepsState { done: string[]; hidden: boolean }

export function useFirstSteps() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const key = ['first-steps', user?.id]
  const q = useQuery({
    queryKey: key, enabled: !!user, staleTime: Infinity,
    queryFn: () => api<{ data: StepsState }>('/auth/steps').then((r) => r.data),
  })
  const save = useMutation({ mutationFn: (s: StepsState) => api('/auth/steps', { method: 'PUT', body: s }) })
  const update = (patch: (s: StepsState) => StepsState) => {
    const cur = qc.getQueryData<StepsState>(key)
    if (!cur) return
    const next = patch(cur)
    qc.setQueryData(key, next) // se ve al instante; si no se pudo guardar, solo se repetirá la tarea
    save.mutate(next)
  }
  return {
    state: q.data,
    complete: (id: string) => update((s) => (s.done.includes(id) ? s : { ...s, done: [...s.done, id] })),
    setHidden: (hidden: boolean) => update((s) => ({ ...s, hidden })),
  }
}

/* Guía en curso: se pide desde la tarjeta de Inicio y la muestra el marco del sistema */
let current: Task | null = null
const listeners = new Set<() => void>()
export function runGuide(task: Task | null) {
  current = task
  listeners.forEach((l) => l())
}
export const useGuide = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => current)
