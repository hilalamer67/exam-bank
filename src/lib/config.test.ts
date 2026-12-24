// ai-assisted
import { describe, expect, it } from 'vitest'
import { readSupabaseConfig } from './config'

describe('readSupabaseConfig', () => {
  it('returns url and key when both are set', () => {
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'k' }),
    ).toEqual({ url: 'http://127.0.0.1:54321', anonKey: 'k' })
  })

  it('throws when the url is missing', () => {
    expect(() => readSupabaseConfig({ VITE_SUPABASE_ANON_KEY: 'k' })).toThrow(/VITE_SUPABASE_URL/)
  })

  it('throws when the key is missing or blank', () => {
    expect(() =>
      readSupabaseConfig({ VITE_SUPABASE_URL: 'http://localhost', VITE_SUPABASE_ANON_KEY: '  ' }),
    ).toThrow(/VITE_SUPABASE_ANON_KEY/)
  })

  it('throws when the url is not a valid URL', () => {
    expect(() =>
      readSupabaseConfig({ VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_ANON_KEY: 'k' }),
    ).toThrow(/not a valid URL/)
  })
})
