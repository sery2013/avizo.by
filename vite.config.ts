import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Сайт живёт на своём домене avizo.by, поэтому всегда в корне.
const base = '/'

export default defineConfig({
  base,
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  plugins: [react()],
  build: {
    outDir: 'dist',
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
})
