import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/** Títulos (mientras dura, al terminar) que no son «Registrando X…» / «X registrado». */
const TITLES: Record<string, [string, string]> = {
  pagos: ['Procesando pagos…', 'Pagos procesados'],
  rendición: ['Enviando rendición…', 'Rendición enviada a revisión'],
  observación: ['Devolviendo rendición…', 'Rendición observada'],
  aprobación: ['Aprobando préstamo…', 'Préstamo aprobado'],
  planilla: ['Generando planilla…', 'Planilla generada'],
  actualización: ['Actualizando planilla…', 'Planilla actualizada'],
  cierre: ['Cerrando periodo…', 'Periodo cerrado'],
  importación: ['Importando datos…', 'Importación terminada'],
  evaluación: ['Guardando evaluación…', 'Evaluación guardada'],
  'eliminar contrato': ['Eliminando contrato…', 'Contrato eliminado'],
  'eliminar préstamo': ['Eliminando préstamo…', 'Préstamo eliminado'],
  'anular compra': ['Anulando compra…', 'Compra anulada'],
  'anular gasto': ['Anulando gasto…', 'Gasto anulado'],
  'rechazar préstamo': ['Rechazando préstamo…', 'Préstamo rechazado'],
  'editar gasto': ['Guardando cambios…', 'Gasto actualizado'],
  docente: ['Registrando docente…', 'Docente registrado'],
  'editar docente': ['Guardando cambios…', 'Docente actualizado'],
  'abrir caja': ['Abriendo caja chica…', 'Caja chica abierta'],
  'fondo de caja': ['Cambiando el fondo…', 'Fondo actualizado'],
  'cerrar caja': ['Cerrando caja chica…', 'Caja chica cerrada'],
  arqueo: ['Guardando arqueo…', 'Arqueo guardado'],
  'resolver arqueo': ['Guardando decisión…', 'Arqueo resuelto'],
  'pedir reposición': ['Pidiendo reposición…', 'Reposición pedida'],
  'reponer caja': ['Registrando entrega…', 'Reposición entregada'],
  'observar reposición': ['Devolviendo reposición…', 'Reposición observada'],
  solicitud: ['Enviando solicitud…', 'Solicitud enviada'],
}

/**
 * Mientras se registra, procesa, aprueba o elimina algo que mueve dinero o muchos datos (los casos, en `what`): la hoja se va escribiendo y, cuando el servidor confirma, recibe el sello (rojo, con un tacho si es una eliminación o anulación, o con una X si es un rechazo).
 * El sello solo aparece con `done`; antes no se anuncia ningún paso como terminado, porque el servidor
 * guarda todo junto (tiempos en lib/registerProgress). Tapa la página y la deja inactiva para que no se envíe dos veces ni se cambie nada.
 */
export default function RegisterProgress({ done, what, code, customer, details, saving, opening, slowNote = 'Está tardando más de lo normal.' }: {
  done: boolean
  what: 'contrato' | 'boleta' | 'factura' | 'compra' | 'préstamo' | 'movimiento' | 'gasto' | 'pagos' | 'rendición' | 'observación' | 'reembolso' | 'aprobación'
    | 'planilla' | 'actualización' | 'cierre' | 'importación' | 'evaluación' | 'eliminar contrato' | 'eliminar préstamo' | 'anular compra' | 'anular gasto'
    | 'rechazar préstamo' | 'solicitud' | 'editar gasto' | 'docente' | 'editar docente'
    | 'abrir caja' | 'fondo de caja' | 'cerrar caja' | 'arqueo' | 'resolver arqueo' | 'pedir reposición' | 'reponer caja' | 'observar reposición'
    | 'aplazamiento' | 'reprogramación' | 'refinanciamiento'
  code?: string
  customer: string // a nombre de quién (en un movimiento, de dónde a dónde; en pagos, cuántas cuotas; en un gasto, en qué; en una rendición, el mes)
  details: string[]
  saving: string // qué se está guardando
  opening: string // a dónde se va al terminar
  slowNote?: string // qué decir si pasa de 8 segundos
}) {
  const name = what[0].toUpperCase() + what.slice(1)
  const [during, after] = TITLES[what]
    ?? [`Registrando ${what}…`, `${name} ${/o$/.test(what) ? 'registrado' : 'registrada'}`]
  const removal = /^(eliminar|anular)/.test(what)
  const refusal = what.startsWith('rechazar')
  const mark = removal ? 'M100 101h24M108 101v-4h8v4M103 101l2 19h14l2-19' : refusal ? 'M103 99l18 18M121 99l-18 18' : 'M100.5 109l8 8 15.5-17'
  const box = useRef<HTMLDivElement>(null)
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const root = document.getElementById('root')
    const before = document.activeElement as HTMLElement | null
    root?.setAttribute('inert', '')
    box.current?.focus()
    // Puede quedar una ficha abierta detrás (Modal, fuera de #root): que Escape no la cierre a medio envío
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') e.stopImmediatePropagation() }
    window.addEventListener('keydown', onKey, true)
    const t = setTimeout(() => setSlow(true), 8000)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey, true)
      root?.removeAttribute('inert')
      before?.focus({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div className="cp-back fixed inset-0 z-[70] grid place-items-center bg-black/55 p-4 backdrop-blur-sm">
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={done ? after : during} aria-busy={!done}
        className="cp-card w-full max-w-sm rounded-2xl border border-slate-200 bg-surface px-6 pt-7 pb-6 text-center shadow-2xl outline-none">
        <svg viewBox="0 0 160 150" className={`cp mx-auto h-40 ${done ? 'is-done' : ''}`} aria-hidden="true">
          <rect className="cp-sheet-back" x="42" y="16" width="84" height="116" rx="7" />
          <g className="cp-sheet">
            <rect className="cp-paper" x="36" y="10" width="84" height="116" rx="7" />
            <path className="cp-head" d="M48 25h30" />
            {['M48 42h60', 'M48 53h52', 'M48 64h60', 'M48 75h38'].map((d, i) => (
              <path key={d} className="cp-line" pathLength={1} d={d} style={{ animationDelay: `${i * 0.45}s` }} />
            ))}
            <path className="cp-sign" pathLength={1} d="M50 108c6-14 11-14 9-3s6 4 10-4 5 9 10 3 6 1 13-1" />
            <path className="cp-rule" d="M48 114h48" />
          </g>
          <g className="cp-pen">
            <path d="M0 0l3.5-10L22-28.5l6.5 6.5L10-3.5z" />
            <path className="cp-nib" d="M0 0l3.5-10 6.5 6.5z" />
          </g>
          <g className={`cp-stamp ${removal ? 'is-red is-removal' : refusal ? 'is-red' : ''}`}>
            <circle cx="112" cy="108" r="25" />
            <path pathLength={1} d={mark} />
          </g>
        </svg>

        <div role="status">
          <h2 className="mt-3 text-lg font-semibold text-slate-900">{done ? after : during}</h2>
          {code && <p className="mt-0.5 font-mono text-sm font-medium text-brand-700">{code}</p>}
          <p className="mt-1 text-sm break-words text-slate-600">{customer}</p>
        </div>
        <p className="mt-1 text-xs text-slate-500">{details.join(' · ')}</p>

        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full bg-brand-600 ${done ? 'w-full' : 'cp-bar w-2/5'}`} />
        </div>
        <p className="mt-2 min-h-4 text-xs text-slate-500">
          {done ? opening : slow ? `${slowNote} No cierres ni recargues la página.` : saving}
        </p>
      </div>
    </div>,
    document.body,
  )
}
