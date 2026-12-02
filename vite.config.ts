import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'

// tanstackStart: pages + server functions in one project.
// nitro: packages the server for hosting (detects Vercel automatically when building there).
export default defineConfig({
  plugins: [tanstackStart(), nitro(), viteReact()],
})
