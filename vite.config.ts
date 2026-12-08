import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In dev, /api calls go to the local FastAPI server (uvicorn on :8000).
// On Vercel, /api is served by the Python functions in /api.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
