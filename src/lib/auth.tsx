import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, tokenStore } from './api'
import { persistCache, restoreCache, wipeCache } from './cache'
import type { ApiResponse, User } from './types'

interface AuthState {
  user: User | null
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
  /** Vuelve a leer el usuario (p. ej. tras editar el perfil). */
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(() => tokenStore.get() !== null)
  const qc = useQueryClient()

  // Catálogos guardados de este usuario (nunca datos personales): ver lib/cache.ts
  const userId = user?.id
  useEffect(() => (userId ? persistCache(qc, userId) : undefined), [qc, userId])

  useEffect(() => {
    if (!tokenStore.get()) return
    api<ApiResponse<User>>('/auth/me')
      .then((r) => { restoreCache(qc, r.data.id); setUser(r.data) })
      .catch(() => { tokenStore.clear(); wipeCache(qc) })
      .finally(() => setLoading(false))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onLogout = () => { wipeCache(qc); setUser(null) }
    window.addEventListener('gnsis:logout', onLogout)
    return () => window.removeEventListener('gnsis:logout', onLogout)
  }, [qc])

  const login = useCallback(async (username: string, password: string) => {
    const r = await api<ApiResponse<{ access_token: string; user: User }>>('/auth/login', {
      method: 'POST',
      body: { username, password },
    })
    tokenStore.set(r.data.access_token)
    restoreCache(qc, r.data.user.id)
    setUser(r.data.user)
  }, [qc])

  const logout = useCallback(() => {
    tokenStore.clear()
    wipeCache(qc)
    setUser(null)
  }, [qc])

  const refresh = useCallback(async () => {
    const r = await api<ApiResponse<User>>('/auth/me')
    setUser(r.data)
  }, [])

  return <AuthContext.Provider value={{ user, loading, login, logout, refresh }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}
