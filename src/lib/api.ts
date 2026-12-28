const TOKEN_KEY = 'gnsis.token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  errors?: { field: string; message: string }[]

  constructor(status: number, message: string, errors?: { field: string; message: string }[]) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

type Query = Record<string, string | number | boolean | null | undefined>

export async function api<T>(path: string, opts: { method?: string; body?: unknown; query?: Query; file?: Blob } = {}): Promise<T> {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  }
  const qs = params.toString()
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (opts.file) headers['Content-Type'] = 'application/octet-stream'
  else if (opts.body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(`/api${path}${qs ? `?${qs}` : ''}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.file ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  })

  // La contraseña se cambió mientras este pedido viajaba con la sesión anterior: se repite con la nueva
  const latest = tokenStore.get()
  if (res.status === 401 && path !== '/auth/login' && token && latest && latest !== token) return api<T>(path, opts)

  const json = await res.json().catch(() => null)
  if (!res.ok || json?.success === false) {
    if (res.status === 401 && path !== '/auth/login') {
      tokenStore.clear()
      window.dispatchEvent(new Event('gnsis:logout'))
    }
    if (res.status === 403) window.dispatchEvent(new Event('gnsis:perms')) // quizá le cambiaron los permisos: se vuelven a leer
    throw new ApiError(res.status, json?.message ?? `Error ${res.status}`, json?.errors)
  }
  return json as T
}
