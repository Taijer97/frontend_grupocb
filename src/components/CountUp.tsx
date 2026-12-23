import { useEffect, useRef, useState } from 'react'

const NUM = /-?\d[\d,]*(?:\.\d+)?/
const DURATION = 700

/**
 * Muestra un texto con número («S/ 1,234.50», «42», «3 cuotas») con un conteo rápido hasta su valor.
 * Anima desde 0 la primera vez y desde el valor anterior cuando cambia. Sin animación si el sistema
 * pide reducir movimiento. Conserva el prefijo, el sufijo y los decimales del texto.
 */
export default function CountUp({ text }: { text: string }) {
  const m = NUM.exec(text)
  const target = m ? Number(m[0].replace(/,/g, '')) : NaN
  const decimals = m?.[0].includes('.') ? m[0].split('.')[1].length : 0
  const grouped = !!m && (m[0].includes(',') || Math.abs(target) >= 1000)
  const from = useRef(0)  // valor mostrado ahora (de ahí parte la siguiente animación)
  const [shown, setShown] = useState(() => (reduceMotion() ? target : 0))

  useEffect(() => {
    if (!Number.isFinite(target)) return
    if (reduceMotion() || from.current === target) { setShown(target); from.current = target; return }
    const start = from.current
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / DURATION)) // el primer cuadro puede ser anterior a t0
      const eased = 1 - (1 - k) ** 3
      from.current = start + (target - start) * eased
      setShown(from.current)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target])

  if (!m || !Number.isFinite(target)) return <>{text}</>
  const num = shown.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouped })
  return <>{text.slice(0, m.index)}{num}{text.slice(m.index + m[0].length)}</>
}

function reduceMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
