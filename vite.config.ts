import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' damit die App auch unter github.io/<repo>/ läuft
export default defineConfig({
  base: './',
  plugins: [react()],
})
