import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/v1/requirements': {
        target: 'http://localhost:8002',
        changeOrigin: true,
      },
      '/api/v1/diagram-validation': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
