/** Tema claro / oscuro / según el sistema. Se guarda en localStorage y se aplica como clase .dark en <html>. */
import { useSyncExternalStore } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
const KEY = 'gnsis.theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

export function getPref(): ThemePref {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' ? v : 'system'
}

const resolved = (p: ThemePref) => (p === 'system' ? (media.matches ? 'dark' : 'light') : p)

function apply(animate: boolean) {
  const root = document.documentElement
  if (animate) {
    root.classList.add('theme-transition')
    setTimeout(() => root.classList.remove('theme-transition'), 250)
  }
  root.classList.toggle('dark', resolved(getPref()) === 'dark')
  listeners.forEach((l) => l())
}

export function setPref(p: ThemePref) {
  if (p === 'system') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, p)
  apply(true)
}

media.addEventListener('change', () => getPref() === 'system' && apply(true))
window.addEventListener('storage', (e) => e.key === KEY && apply(false))

export function useTheme() {
  const pref = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, getPref)
  return { pref, dark: resolved(pref) === 'dark', setPref }
}
