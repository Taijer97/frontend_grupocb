import { useEffect, useRef, useState } from 'react'

/**
 * Copia editable de lo que devuelve el servidor. Si llegan datos nuevos (o se vuelve a la pestaña) solo se reemplaza
 * cuando el usuario no la había tocado: lo escrito sin guardar no se pierde.
 */
export function useDraft<T>(data: T | undefined, initial: T) {
  const [draft, setDraft] = useState<T>(data ?? initial)
  const latest = useRef(draft)
  latest.current = draft
  const base = useRef<T | undefined>(data)
  useEffect(() => {
    if (data === undefined || data === base.current) return
    const untouched = base.current === undefined || JSON.stringify(latest.current) === JSON.stringify(base.current)
    base.current = data
    if (untouched) setDraft(data)
  }, [data])
  return [draft, setDraft] as const
}
