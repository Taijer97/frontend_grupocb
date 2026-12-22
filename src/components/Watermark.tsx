/**
 * Marca de agua con el isotipo de la Cooperativa CB (solo la «CB» con la figura, sin el texto), muy tenue,
 * centrada en el documento. Va encima del contenido pero sin recibir clics, así no la tapan los fondos de las tablas.
 *
 * - `page` (reportes de varias hojas): al imprimir queda fija en la hoja, así sale en cada página.
 * - sin `page`: centrada en su contenedor, que debe tener `relative` (p. ej. cada recibo de la hoja).
 */
export default function Watermark({ page = false, size = '62%' }: { page?: boolean; size?: string }) {
  return (
    <div aria-hidden className={`watermark pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden ${page ? 'print:fixed' : ''}`}>
      <img src="/cb-isotipo.png" alt="" className="max-h-[80%] opacity-[0.07] mix-blend-multiply select-none" style={{ width: size }} />
    </div>
  )
}
