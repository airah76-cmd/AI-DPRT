import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'

// tanstackStart: pages + server functions in one project.
// nitro: packages the server for hosting (detects Vercel automatically when building there).
export default defineConfig({
  // maxDuration (seconds): one AI review may need two calls (tickets 07 and 13).
  plugins: [tanstackStart(), nitro({ vercel: { functions: { maxDuration: 300 } } }), viteReact()],
})
