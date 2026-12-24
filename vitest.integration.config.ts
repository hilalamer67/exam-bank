// ai-assisted: integration tests against a local Supabase (`supabase start`).
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    testTimeout: 20000,
  },
})
