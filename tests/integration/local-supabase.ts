// ai-assisted: connection settings shared by integration tests that write data.
export const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
export const anonKey = process.env.SUPABASE_ANON_KEY ?? ''
export const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
export const hasLocalSupabase = Boolean(anonKey && serviceKey)

// Set in supabase/seed.sql, for local development and CI only.
export const LOCAL_JOIN_CODE = 'local-dev-code'

if (process.env.CI && !hasLocalSupabase) {
  throw new Error('Supabase keys are missing in CI: integration tests must not be skipped')
}

if (serviceKey && !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('These tests write and delete data: run them only against a local Supabase')
}
