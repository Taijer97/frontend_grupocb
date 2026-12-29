import type { Product } from './types'

/** Lo elegido de un producto en la ventana de stock: cantidad, o sus equipos si lleva serie. */
export interface StockPick { product: Product; quantity: number; unitIds: number[] }

/** Suma lo elegido a la línea del mismo producto, si ya estaba; si no, crea una con `create`. */
export function mergePicks<L extends StockPick>(lines: L[], picks: StockPick[], create: (p: StockPick, index: number) => L): L[] {
  const next = [...lines]
  let made = 0
  for (const p of picks) {
    const i = next.findIndex((l) => l.product.id === p.product.id)
    if (i >= 0) next[i] = { ...next[i], quantity: (next[i].quantity || 0) + p.quantity, unitIds: [...next[i].unitIds, ...p.unitIds] }
    else next.push(create(p, made++))
  }
  return next
}
