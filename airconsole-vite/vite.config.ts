import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  server: {
    port: 3000,
    host: true, // Allow external access
    allowedHosts: ['.trycloudflare.com'], // Allow cloudflared tunnels
  },
  build: {
    rollupOptions: {
      input: {
        screen: resolve(__dirname, 'screen.html'),
        controller: resolve(__dirname, 'controller.html'),
      },
    },
  },
})
