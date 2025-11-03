import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:9977',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:9977',
        changeOrigin: true,
      },
      '/events': {
        target: 'http://localhost:9977',
        changeOrigin: true,
      },
      // WebSocket 代理配置
      '/ws': {
        target: 'ws://localhost:9977',
        changeOrigin: true,
        ws: true,
      },
    },
  },
})

