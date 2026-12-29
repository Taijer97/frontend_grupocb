import { tokenStore } from './api'

/** Descarga un archivo de la API con el token de sesión (un enlace simple no envía la autorización). */
export async function downloadFile(path: string, query: Record<string, string | number | boolean | null | undefined> = {}, body?: unknown) {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) if (v !== '' && v != null) params.set(k, String(v))
  const qs = params.toString()
  const headers: Record<string, string> = { Authorization: `Bearer ${tokenStore.get()}` }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(`/api${path}${qs ? `?${qs}` : ''}`,
    body === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(body) })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.message ?? `No se pudo descargar (error ${res.status})`)
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'archivo'
  const url = URL.createObjectURL(await res.blob())
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return name
}
