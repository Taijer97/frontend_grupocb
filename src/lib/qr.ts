/**
 * Lee el QR de una imagen (pegada o subida) o de un PDF, todo dentro del navegador.
 * Usa el lector del navegador (BarcodeDetector) si existe y, si no lo encuentra, jsQR.
 * pdf.js solo se descarga cuando se sube un PDF.
 */
import jsQR from 'jsqr'

type Detector = { detect: (src: CanvasImageSource | ImageBitmap) => Promise<{ rawValue: string }[]> }
const Native = () => (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector

async function decodeCanvas(canvas: HTMLCanvasElement): Promise<string | null> {
  const N = Native()
  if (N) {
    try {
      const r = await new N({ formats: ['qr_code'] }).detect(canvas)
      if (r[0]?.rawValue) return r[0].rawValue
    } catch { /* sigue con jsQR */ }
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const full = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const hit = jsQR(full.data, full.width, full.height)
  if (hit?.data) return hit.data
  // En una página completa el QR es pequeño: se prueba por cuadrantes (con solape)
  const w = Math.ceil(canvas.width * 0.6)
  const h = Math.ceil(canvas.height * 0.6)
  for (const [x, y] of [[0, 0], [canvas.width - w, 0], [0, canvas.height - h], [canvas.width - w, canvas.height - h]]) {
    const part = ctx.getImageData(x, y, w, h)
    const r = jsQR(part.data, part.width, part.height)
    if (r?.data) return r.data
  }
  return null
}

function toCanvas(src: CanvasImageSource, width: number, height: number, maxSide = 2400) {
  const k = Math.min(1, maxSide / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * k)
  canvas.height = Math.round(height * k)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function fromImage(blob: Blob): Promise<string | null> {
  const bmp = await createImageBitmap(blob)
  try {
    return await decodeCanvas(toCanvas(bmp, bmp.width, bmp.height))
  } finally {
    bmp.close()
  }
}

async function fromPdf(file: Blob): Promise<string | null> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  try {
    for (let n = 1; n <= Math.min(doc.numPages, 3); n++) {
      const page = await doc.getPage(n)
      for (const scale of [2.5, 4]) {
        const viewport = page.getViewport({ scale })
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        await page.render({ canvas, canvasContext: ctx, viewport, background: '#ffffff' }).promise
        const v = await decodeCanvas(canvas)
        if (v) return v
      }
    }
    return null
  } finally {
    void task.destroy()
  }
}

export const isPdf = (f: Blob) => f.type === 'application/pdf' || (f instanceof File && /\.pdf$/i.test(f.name))

/** Texto del QR del archivo (imagen o PDF), o null si no tiene uno legible. */
export function readQr(file: Blob): Promise<string | null> {
  return isPdf(file) ? fromPdf(file) : fromImage(file)
}

/** Un cuadro de la cámara: lector del navegador si existe; si no, jsQR sobre una copia reducida del cuadro. */
let native: Detector | null | undefined
const frameCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null
export async function readQrFrame(video: HTMLVideoElement): Promise<string | null> {
  if (native === undefined) { const N = Native(); native = N ? new N({ formats: ['qr_code'] }) : null }
  if (native) {
    try {
      const r = await native.detect(video)
      return r[0]?.rawValue ?? null
    } catch { native = null }
  }
  const w = video.videoWidth
  const h = video.videoHeight
  if (!w || !h || !frameCanvas) return null
  const k = Math.min(1, 960 / Math.max(w, h))
  frameCanvas.width = Math.round(w * k)
  frameCanvas.height = Math.round(h * k)
  const ctx = frameCanvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(video, 0, 0, frameCanvas.width, frameCanvas.height)
  const img = ctx.getImageData(0, 0, frameCanvas.width, frameCanvas.height)
  return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null
}

/** Hay cámara posible: el navegador lo permite y la página es segura (https o localhost). */
export const cameraAvailable = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext
