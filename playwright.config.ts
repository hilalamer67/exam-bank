// ai-assisted: I-06, the main path in a real browser against a local Supabase (`supabase start`).
import { defineConfig } from '@playwright/test'
import { anonKey, hasLocalSupabase, url } from './tests/integration/local-supabase'

const PORT = 4173

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The installed Chrome, so nothing extra is downloaded.
    channel: 'chrome',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // These values win over .env.local, so the test never reaches the real project.
  webServer: hasLocalSupabase
    ? {
        command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        env: { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey },
      }
    : undefined,
})
