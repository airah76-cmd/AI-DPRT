import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts so tests do not load the app's server plugins.
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
})
