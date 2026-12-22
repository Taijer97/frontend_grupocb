import { useIsFetching, useIsMutating } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

/** Barra fina arriba de la pantalla mientras se cargan o guardan datos: avisa al instante que la app
 *  está trabajando. Aparece solo si tarda más de 150 ms, para no parpadear en lo que ya es rápido. */
export default function FetchBar() {
  const busy = useIsFetching() + useIsMutating() > 0
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!busy) { setShow(false); return }
    const t = setTimeout(() => setShow(true), 150)
    return () => clearTimeout(t)
  }, [busy])
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden transition-opacity duration-300 print:hidden ${show ? 'opacity-100' : 'opacity-0'}`}>
      {show && <div className="fetch-bar h-full w-1/3 rounded-full bg-brand-500" />}
    </div>
  )
}
