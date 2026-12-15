import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { aurenApiPlugin } from './scripts/vite-api-plugin.js'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    // `npm run dev` = the site AND the API on one port (5173).
    // The plugin only exists while developing; `npm run build` does not use it.
    ...(command === 'serve' ? [aurenApiPlugin()] : [])
  ],
  server: {
    port: 5173
  }
}))
