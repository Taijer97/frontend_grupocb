/**
 * Pone a cada celda de las tablas .rtable el texto de su encabezado en data-label, para que en
 * celular (ver index.css) cada fila se lea como una tarjeta con etiquetas. Observa el DOM, así
 * funciona con filas que se cargan o cambian después.
 */
function labelTable(table: HTMLTableElement) {
  const head = table.tHead?.rows[0]
  if (!head) return
  const labels: string[] = []
  for (const th of Array.from(head.cells)) {
    const text = (th.getAttribute('aria-label') ?? th.textContent ?? '').trim()
    for (let i = 0; i < th.colSpan; i++) labels.push(text)
  }
  for (const section of [...Array.from(table.tBodies), table.tFoot].filter(Boolean) as HTMLTableSectionElement[]) {
    for (const row of Array.from(section.rows)) {
      let col = 0
      for (const cell of Array.from(row.cells)) {
        const label = cell.colSpan > 1 ? '' : (labels[col] ?? '')
        if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label)
        col += cell.colSpan
      }
    }
  }
}

export function startResponsiveTables(root: HTMLElement = document.body): () => void {
  let pending = false
  const run = () => {
    pending = false
    root.querySelectorAll<HTMLTableElement>('table.rtable').forEach(labelTable)
  }
  const schedule = () => {
    if (!pending) {
      pending = true
      requestAnimationFrame(run)
    }
  }
  const observer = new MutationObserver(schedule)
  observer.observe(root, { childList: true, subtree: true, characterData: true })
  run()
  return () => observer.disconnect()
}
