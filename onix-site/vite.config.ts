import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The Go server serves the built site at / (SITE_DIR=../onix-site/dist).
// In dev, API calls and the APK download are proxied to the local server.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/v1': 'http://localhost:8080',
      '/download': 'http://localhost:8080',
    },
  },
})
