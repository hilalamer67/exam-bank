// ai-assisted: smoke test that the local Supabase stack (Auth, Storage, REST) is reachable.
// Needs SUPABASE_URL and SUPABASE_ANON_KEY from `supabase status -o env` (CI sets them).
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
const anonKey = process.env.SUPABASE_ANON_KEY ?? ''

if (process.env.CI && !anonKey) {
  throw new Error('SUPABASE_ANON_KEY is missing in CI: integration tests must not be skipped')
}

describe.skipIf(!anonKey)('local Supabase', () => {
  it('Auth service is healthy', async () => {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: anonKey } })
    expect(res.status).toBe(200)
  })

  it('Storage service answers for the anon role', async () => {
    const supabase = createClient(url, anonKey)
    const { error } = await supabase.storage.listBuckets()
    expect(error).toBeNull()
  })

  it('REST API answers', async () => {
    const res = await fetch(`${url}/rest/v1/`, { headers: { apikey: anonKey } })
    expect(res.ok).toBe(true)
  })
})
