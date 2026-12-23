/** Recorrido de bienvenida: si el usuario ya lo vio se guarda en el servidor (le sigue en cualquier equipo). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { modalIsOpen } from '../components/ui'
import { api } from './api'
import { useAuth } from './auth'

interface TourState { seen: boolean; newcomer: boolean }

/** Quien nunca usó el sistema lo ve solo al entrar; a los demás se les invita una vez en Inicio. */
export function useTour() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const key = ['tour', user?.id]
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<{ data: TourState }>('/auth/tour').then((r) => r.data),
    enabled: !!user, staleTime: Infinity,
  })
  const save = useMutation({ mutationFn: () => api('/auth/tour', { method: 'PUT' }) })
  const [running, setRunning] = useState(false)
  const pending = q.data ? !q.data.seen : false
  const auto = pending && !!q.data?.newcomer

  useEffect(() => {
    if (!auto) return
    // Un momento después de entrar, para que ya estén el menú y la tienda
    const t = setTimeout(() => { if (!modalIsOpen()) setRunning(true) }, 900)
    return () => clearTimeout(t)
  }, [auto])

  const start = useCallback(() => setRunning(true), [])
  const finish = () => {
    setRunning(false)
    if (!pending) return
    qc.setQueryData<TourState>(key, { seen: true, newcomer: false })
    save.mutate()
  }
  return { running, invite: pending && !auto, start, finish }
}
