import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Served by the Go server at /admin in production (ADMIN_DIR=../onix-admin/dist).
// In dev, API calls are proxied to the local server so everything is same-origin.
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/v1': { target: 'http://localhost:8080', ws: true },
    },
  },
})
