import { useIsFetching, useIsMutating } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

/** Marca del sistema: isotipo de Grupo CB y, si no es compacta, el nombre (los comprobantes usan el logo de la cooperativa). */
export const APP_NAME = 'Grupo CB'

/**
 * Animación: entra creciendo (como la flecha del logo) y el nombre se desliza; al pasar el mouse se eleva y
 * lo recorre un brillo; si la app tarda en cargar o guardar datos, un aro azul y verde gira alrededor.
 */
export default function Logo({ compact = false }: { compact?: boolean }) {
  const busy = useIsFetching() + useIsMutating() > 0
  const [spin, setSpin] = useState(false)
  useEffect(() => {
    if (!busy) { setSpin(false); return }
    const t = setTimeout(() => setSpin(true), 400) // solo si de verdad tarda
    return () => clearTimeout(t)
  }, [busy])
  // el brillo solo existe mientras pasa (una capa con máscara siempre presente se ve como un recuadro)
  const [shine, setShine] = useState(0)
  useEffect(() => {
    if (!shine) return
    const t = setTimeout(() => setShine(0), shine === 1 ? 2400 : 1000)
    return () => clearTimeout(t)
  }, [shine])
  useEffect(() => { setShine(1) }, [])

  return (
    <span className="brand-logo flex items-center gap-2" onMouseEnter={() => setShine((n) => (n ? n : 2))}>
      <span className={`brand-mark relative shrink-0 ${spin ? 'busy' : ''}`}>
        <span aria-hidden className="ring" />
        <img src="/grupocb-isotipo.png" alt="Grupo CB" className="h-8 w-auto" />
        {shine > 0 && <span aria-hidden className={`shine ${shine === 2 ? 'hover' : ''}`} />}
      </span>
      {!compact && (
        <span className="brand-name leading-none">
          <span className="block text-[1.0625rem] font-extrabold tracking-tight italic">
            <span className="text-[#0f2a5c] dark:text-white">GRUPO</span><span className="brand-cb text-[#1a56c4] dark:text-sky-400">CB</span>
          </span>
          <span className="mt-0.5 block text-[0.53125rem] font-semibold tracking-[0.2em] text-slate-500">GRUPO EMPRESARIAL</span>
        </span>
      )}
    </span>
  )
}
