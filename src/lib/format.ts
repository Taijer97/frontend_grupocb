export const money = (v: string | number | null | undefined, sign = 'S/') =>
  `${sign} ${Number(v ?? 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

export const voucherLabel = (type: 'I' | 'T', series: number | null, num: number | null) =>
  `${type === 'I' ? 'Factura' : 'Boleta'} ${String(series ?? 0).padStart(3, '0')}-${String(num ?? 0).padStart(6, '0')}`

/** Las notas del sistema anterior vienen como HTML del editor de Ext JS: se muestran como texto plano. */
export const htmlToText = (html: string | null | undefined) => {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(html.replace(/<(br|div|p)[^>]*>/gi, '\n$&'), 'text/html')
  return (doc.body.textContent ?? '').replace(/​/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()
}

export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Opciones de mes para un <select>: valor «2026-12-01», de `from` a `to` meses desde el actual. */
export const monthOptions = (from: number, to: number, base = new Date()) =>
  Array.from({ length: to - from + 1 }, (_, k) => {
    const d = new Date(base.getFullYear(), base.getMonth() + from + k, 1)
    return { value: isoDate(d), label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` }
  })

/** Fecha AAAA-MM-DD según el reloj del equipo. No usar toISOString(): da la hora UTC y en Perú, desde las 7 p. m., ya es mañana. */
export const isoDate = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
