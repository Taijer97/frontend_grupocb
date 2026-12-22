/**
 * Pantalla de carga (está en index.html). Sale cada vez que se carga la página: al abrir el sistema y al recargar
 * (al cambiar de pantalla dentro del sistema no se recarga, así que no sale). La app avanza la barra con
 * splashStep() y la quita con hideSplash() cuando ya tiene la sesión y los datos de inicio.
 */
const FIRST_KEY = 'gnsis.splash'
const firstInTab = (() => {
  try { return sessionStorage.getItem(FIRST_KEY) === null } catch { return true }
})()
// tiempo mínimo desde que empezó a cargar la página: la animación completa la primera vez; algo más corta al recargar
const MIN_MS = firstInTab ? 1600 : 1100
let gone = false

const parts = () => {
  const el = document.getElementById('splash')
  return el && getComputedStyle(el).display !== 'none' ? { el, m: document.getElementById('splash-msg'), b: document.getElementById('splash-bar') } : null
}

export function splashStep(text: string, pct: number) {
  const p = gone ? null : parts()
  if (!p) return
  if (p.m) p.m.textContent = text
  if (p.b) p.b.style.width = `${Math.min(100, Math.max(0, pct))}%`
}

export function hideSplash() {
  if (gone) return
  gone = true
  ;(window as unknown as { __splashReady?: boolean }).__splashReady = true
  try { sessionStorage.setItem(FIRST_KEY, '1') } catch { /* modo privado */ }
  const p = parts()
  if (!p) { document.getElementById('splash')?.remove(); return }
  if (p.m) p.m.textContent = 'Listo'
  if (p.b) p.b.style.width = '100%'
  const wait = Math.max(0, MIN_MS - performance.now())
  window.setTimeout(() => {
    p.el.classList.add('out')
    window.setTimeout(() => p.el.remove(), 500)
  }, wait + 180)
}

/** Espera a que una imagen esté en caché (si falla, sigue igual). */
export const preloadImage = (src: string) => new Promise<void>((res) => {
  const i = new Image()
  i.onload = i.onerror = () => res()
  i.src = src
})

/** Una promesa que nunca tarda más que ms: la carga inicial no se queda colgada por un pedido lento. */
export const atMost = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p.then(() => undefined, () => undefined), new Promise<void>((r) => setTimeout(r, ms))])
