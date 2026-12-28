import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'demo',
  base: './',
  publicDir: false,
  plugins: [react()],
  build: { outDir: '../demo-dist', emptyOutDir: true, assetsInlineLimit: () => true, rollupOptions: { input: 'demo/app.html' } },
})
