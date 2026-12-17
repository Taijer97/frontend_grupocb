/** Montos en letras como en los comprobantes: 150 → «CIENTO CINCUENTA CON 00/100 NUEVOS SOLES». */
const U = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE',
  'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIUNO', 'VEINTIDÓS', 'VEINTITRÉS',
  'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE']
const D = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA']
const C = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS',
  'OCHOCIENTOS', 'NOVECIENTOS']

function hundreds(n: number): string {
  if (n === 100) return 'CIEN'
  const c = Math.floor(n / 100), r = n % 100
  const rest = r < 30 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? ` Y ${U[r % 10]}` : '')
  return [C[c], rest].filter(Boolean).join(' ')
}

export function intWords(n: number): string {
  if (n === 0) return 'CERO'
  const millions = Math.floor(n / 1_000_000), thousands = Math.floor((n % 1_000_000) / 1000), rest = n % 1000
  const parts: string[] = []
  if (millions) parts.push(millions === 1 ? 'UN MILLÓN' : `${intWords(millions).replace(/UNO$/, 'UN')} MILLONES`)
  if (thousands) parts.push(thousands === 1 ? 'MIL' : `${hundreds(thousands).replace(/UNO$/, 'UN')} MIL`)
  if (rest) parts.push(hundreds(rest))
  return parts.join(' ')
}

export function amountInWords(value: string | number, currency = 'NUEVOS SOLES'): string {
  const cents = Math.round(Number(value) * 100)
  return `${intWords(Math.floor(cents / 100))} CON ${String(cents % 100).padStart(2, '0')}/100 ${currency}`
}
