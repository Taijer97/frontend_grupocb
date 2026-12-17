/** Avisos breves ("toasts"). Se usan desde cualquier parte: toast.success('Contrato registrado'). */
import { useSyncExternalStore } from 'react'

export type ToastKind = 'success' | 'error' | 'info'
export interface Toast { id: number; kind: ToastKind; message: string; detail?: string }

let items: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function push(kind: ToastKind, message: string, detail?: string, ms = kind === 'error' ? 7000 : 4000) {
  const id = nextId++
  items = [...items.slice(-3), { id, kind, message, detail }]
  emit()
  setTimeout(() => dismiss(id), ms)
}

export function dismiss(id: number) {
  items = items.filter((t) => t.id !== id)
  emit()
}

export const toast = {
  success: (message: string, detail?: string) => push('success', message, detail),
  error: (message: string, detail?: string) => push('error', message, detail),
  info: (message: string, detail?: string) => push('info', message, detail),
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l) },
    () => items,
  )
}
