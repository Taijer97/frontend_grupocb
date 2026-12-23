import { Compass } from 'lucide-react'
import { useAuth } from '../lib/auth'
import Guide, { type GuideStep } from './Guide'
import { APP_NAME } from './Logo'
import { Button } from './ui'

const STEPS: GuideStep[] = [
  { target: 'menu', title: 'El menú', text: (m) => m
    ? 'Toca «Menú» para ver los módulos. Solo aparecen las pantallas que tu rol te permite usar.'
    : 'Aquí están los módulos: pulsa uno para ver sus pantallas. Solo aparecen las que tu rol te permite usar.' },
  { target: 'store', title: 'Tu tienda', text: () => 'Es la tienda con la que estás trabajando: el stock y las ventas que ves son de ella. Si tienes varias, cámbiala aquí.' },
  { target: 'search', title: 'Ir directo a una pantalla', text: (m) => m
    ? 'Toca la lupa y escribe, por ejemplo, «contrato» o «stock» para llegar sin pasar por el menú.'
    : <>Escribe, por ejemplo, «contrato» o «stock» para llegar sin pasar por el menú. También se abre con <b>Ctrl K</b>.</> },
  { target: 'tabs', title: 'Lo que tienes abierto', text: (m) => m
    ? 'En «Abiertas» están las pantallas que vas usando, tal como las dejaste. Si el número se pone amarillo, hay datos sin guardar.'
    : <>Cada pantalla que abres queda aquí como pestaña, tal como la dejaste. Un punto <Dot /> amarillo avisa que hay datos sin guardar.</> },
  { target: 'bell', title: 'Tus avisos', text: () => 'La campana muestra un número cuando tienes avisos sin leer.' },
  { target: 'user', title: 'Tu cuenta', text: () => <>Aquí están tu perfil y «Cerrar sesión». Para repetir esta guía, elige <b>Ver el recorrido</b>.</> },
  { target: 'pasos', title: 'Ahora, tus primeros pasos', text: 'Estas son las tareas de tu rol. Elige una y te mostramos cómo se hace en su pantalla.' },
]
const Dot = () => <span aria-hidden className="mx-0.5 inline-block size-2 rounded-full bg-amber-400" />

/** Recorrido de bienvenida por el marco del sistema. */
export default function Tour({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const name = user?.firstname?.split(' ')[0]
  return <Guide onClose={onClose} startLabel="Empezar" steps={[
    { title: `Te damos la bienvenida${name ? `, ${name}` : ''}`,
      text: `En un minuto te mostramos lo principal de ${APP_NAME}. Puedes saltarlo y verlo después desde tu menú.` },
    ...STEPS,
  ]} />
}

/** Invitación para quien ya usaba el sistema: no interrumpe y, si se cierra, no vuelve a salir. */
export function TourInvite({ onStart, onDismiss }: { onStart: () => void; onDismiss: () => void }) {
  return (
    <aside aria-label="Recorrido del sistema"
      className="pop-in fixed right-4 bottom-20 z-30 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-surface p-4 shadow-lg md:bottom-4 print:hidden">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Compass size={17} className="text-brand-600" /> ¿Un recorrido de un minuto?</p>
      <p className="mt-1 text-sm text-slate-600">Te mostramos el menú, el buscador, las pestañas y los avisos.</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDismiss}>No, gracias</Button>
        <Button type="button" onClick={onStart}>Ver recorrido</Button>
      </div>
    </aside>
  )
}
