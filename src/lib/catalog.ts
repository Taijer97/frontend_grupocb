import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { useAuth } from './auth'
import type { ApiList, ApiResponse, Category, CategoryNode, Currency, Location, Manufacturer, Named, TrackingTemplate } from './types'

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: () => api<ApiList<Category>>('/categories').then((r) => r.data) })

export const useCategoryTree = () =>
  useQuery({ queryKey: ['categories', 'tree'], queryFn: () => api<ApiResponse<CategoryNode[]>>('/categories/tree').then((r) => r.data) })

export const useManufacturers = () =>
  useQuery({ queryKey: ['manufacturers'], queryFn: () => api<ApiList<Manufacturer>>('/manufacturers').then((r) => r.data) })

/** Ordena las categorías como árbol, con su nivel de profundidad, para usarlas en un <select>. */
export function flattenTree(nodes: CategoryNode[], depth = 0): (CategoryNode & { depth: number })[] {
  return nodes.flatMap((n) => [{ ...n, depth }, ...flattenTree(n.children, depth + 1)])
}

export const useLocations = () =>
  useQuery({ queryKey: ['locations'], queryFn: () => api<ApiList<Location>>('/locations').then((r) => r.data), staleTime: 300_000 })

export const useCurrencies = () =>
  useQuery({ queryKey: ['currencies'], queryFn: () => api<ApiList<Currency>>('/currencies').then((r) => r.data), staleTime: 300_000 })

export const useTrackingTemplates = () =>
  useQuery({
    queryKey: ['tracking-templates'],
    queryFn: () => api<ApiList<TrackingTemplate>>('/unit-tracking-templates').then((r) => r.data),
    staleTime: 300_000,
  })

export const useStores = () =>
  useQuery({ queryKey: ['stores'], queryFn: () => api<ApiList<Named>>('/stores').then((r) => r.data), staleTime: 300_000 })
/** Todas las sedes, sin la tienda designada del usuario (filtro de Créditos > Créditos). */
export const useAllStores = () =>
  useQuery({ queryKey: ['stores', 'all'], queryFn: () => api<ApiList<Named>>('/stores?all=true').then((r) => r.data), staleTime: 300_000 })

/** Las sedes que el usuario puede ver, trabaje ahora en la que trabaje (Análisis de ventas). Comparte los datos del selector de tienda. */
export function useMyStores() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['auth-store', user?.id],
    queryFn: () => api<{ data: { stores: Named[]; active: number | null; can_all: boolean } }>('/auth/store').then((r) => r.data),
    staleTime: Infinity,
    select: (d) => d.stores,
  })
}

export const useAgreements = () =>
  useQuery({ queryKey: ['agreements'], queryFn: () => api<ApiList<Named>>('/agreements').then((r) => r.data), staleTime: 300_000 })

export const usePaymentMethods = () =>
  useQuery({ queryKey: ['payment-methods'], queryFn: () => api<ApiList<Named>>('/payment-methods').then((r) => r.data), staleTime: 300_000 })

export const useVoucherPacks = () =>
  useQuery({ queryKey: ['voucherpacks'], queryFn: () => api<ApiList<Named>>('/voucherpacks').then((r) => r.data), staleTime: 300_000 })

export const useEmployees = () =>
  useQuery({ queryKey: ['employees'], queryFn: () => api<ApiList<Named>>('/employees').then((r) => r.data), staleTime: 300_000 })

export const useCurrentPacks = () =>
  useQuery({
    queryKey: ['voucherpacks', 'current'],
    queryFn: () => api<ApiResponse<{ contract: number | null; ticket: number | null; invoice: number | null }>>('/voucherpacks/current').then((r) => r.data),
    staleTime: 300_000,
  })
