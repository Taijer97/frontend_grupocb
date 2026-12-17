import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// API_URL: a dónde se redirige /api. Por defecto el backend en :8010.
// `vite --mode sqlite` usa .env.sqlite (backend de demo con SQLite en :8011).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5180,
      strictPort: true,
      proxy: {
        // ws: true también redirige el WebSocket de tiempo real (/api/ws)
        '/api': { target: process.env.API_URL ?? env.API_URL ?? 'http://localhost:8010', ws: true },
      },
    },
  }
})
