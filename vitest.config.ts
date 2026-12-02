import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['*.test.ts', 'server/**/*.test.ts', 'web/**/*.test.{ts,tsx}'], environment: 'node' },
})
