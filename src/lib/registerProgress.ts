import { useMutation } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

/* Tiempos de la animación de registro (components/RegisterProgress). */
const MIN_MS = 900 // mínimo a la vista, para que no parpadee si el servidor responde al instante
const DONE_MS = 1300 // pausa con el sello puesto antes de cambiar de página

/** Espera la respuesta y, si llegó muy rápido, completa el tiempo mínimo. Un error se avisa de inmediato. */
export const withMinTime = <T>(request: Promise<T>): Promise<T> =>
  Promise.all([request, new Promise((ok) => setTimeout(ok, MIN_MS))]).then(([r]) => r)

/** Ejecuta algo (abrir lo registrado) cuando ya se vio el sello; se cancela si se sale de la página antes. */
export function useAfterStamp() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return useCallback((run: () => void) => { timer.current = setTimeout(run, DONE_MS) }, [])
}

/**
 * Envío con la animación completa: `showing` mientras dura y con el sello puesto, `done` cuando el servidor confirmó.
 * Quien lo usa muestra RegisterProgress en lugar de su ventana, que conserva lo escrito por si hay un error.
 * `onSuccess` corre al confirmarse (refrescar datos); `onShown`, cuando ya se vio el sello (cerrar, abrir lo creado).
 */
export function useStamped<T>(request: () => Promise<T>, onSuccess: (r: T) => void, onShown?: (r: T) => void) {
  const [phase, setPhase] = useState<'busy' | 'done' | null>(null)
  const afterStamp = useAfterStamp()
  const clicked = useRef(false) // candado inmediato contra el doble clic
  const m = useMutation({
    mutationFn: () => withMinTime(request()),
    onSettled: () => { clicked.current = false },
    onError: () => setPhase(null),
    onSuccess: (r) => {
      setPhase('done')
      onSuccess(r)
      afterStamp(() => { setPhase(null); onShown?.(r) })
    },
  })
  const run = () => {
    if (clicked.current) return
    clicked.current = true
    setPhase('busy')
    m.mutate()
  }
  return { run, reset: m.reset, data: m.data, error: m.error, showing: phase !== null, done: phase === 'done' }
}
