import type { ReactNode } from 'react'

/**
 * Márgenes de impresión sin el encabezado y pie del navegador (fecha, título, dirección, «1/3»).
 * La página se imprime con margen 0 (ahí el navegador ya no tiene dónde ponerlos) y el margen lo da esta
 * tabla: su encabezado y pie vacíos se repiten en cada hoja, así todas las hojas quedan con margen.
 * En pantalla es un bloque normal.
 */
export default function PrintFrame({ children, top = '12mm', bottom = '14mm', side = '12mm' }:
  { children: ReactNode; top?: string; bottom?: string; side?: string }) {
  return (
    <table className="print-frame block w-full border-collapse print:table">
      <thead className="hidden print:table-header-group"><tr><td style={{ height: top, padding: 0 }} /></tr></thead>
      <tbody className="block print:table-row-group">
        <tr className="block print:table-row">
          <td className="block p-0 print:table-cell" style={{ ['--print-side' as string]: side }}>{children}</td>
        </tr>
      </tbody>
      <tfoot className="hidden print:table-footer-group"><tr><td style={{ height: bottom, padding: 0 }} /></tr></tfoot>
    </table>
  )
}
