/** Prepara el logo elegido: lo pasa a PNG, le quita los bordes vacíos (blancos o transparentes) y lo reduce para imprimir. */
const MAX_W = 700
const MAX_H = 350
const MAX_BYTES = 400_000

function draw(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, scale: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(sw * scale))
  c.height = Math.max(1, Math.round(sh * scale))
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Tu navegador no puede procesar la imagen.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height)
  return { c, ctx }
}

export async function logoPng(file: File): Promise<string> {
  if (file.size > 15_000_000) throw new Error('La imagen pesa más de 15 MB. Usa una más liviana.')
  const img = await createImageBitmap(file).catch(() => { throw new Error('No se pudo abrir la imagen. Usa un archivo PNG o JPG.') })
  // Los bordes se buscan en una copia de hasta 1400 px: alcanza y es rápido aunque la foto sea enorme
  const { c, ctx } = draw(img, 0, 0, img.width, img.height, Math.min(1, 1400 / Math.max(img.width, img.height)))
  img.close()
  const px = ctx.getImageData(0, 0, c.width, c.height).data
  let [x0, y0, x1, y1] = [c.width, c.height, -1, -1]
  for (let y = 0, i = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++, i += 4) {
      if (px[i + 3] < 16 || (px[i] > 245 && px[i + 1] > 245 && px[i + 2] > 245)) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) throw new Error('El logo es blanco o está vacío: no se vería en el papel. Usa la versión en color.')
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1]
  for (let scale = Math.min(1, MAX_W / w, MAX_H / h); ; scale *= 0.8) {
    const url = draw(c, x0, y0, w, h, scale).c.toDataURL('image/png')
    if (url.length * 0.75 <= MAX_BYTES || scale < 0.05) return url
  }
}
