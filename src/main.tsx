import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import './lib/theme'
import { AuthProvider } from './lib/auth'
import { startResponsiveTables } from './lib/responsiveTables'

const queryClient = new QueryClient({
  defaultOptions: {
    // Los cambios llegan por WebSocket (realtime.ts) y cada guardado refresca lo suyo: los datos se reutilizan
    // 5 min sin volver a pedirlos, y lo visitado queda 30 min en memoria (volver a una pantalla es instantáneo).
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 5 * 60_000, gcTime: 30 * 60_000 },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)

startResponsiveTables()
