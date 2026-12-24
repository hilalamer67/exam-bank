// ai-assisted: reads and validates the Supabase settings from Vite env vars.
export interface SupabaseConfig {
  url: string
  anonKey: string
}

export function readSupabaseConfig(env: Record<string, string | undefined>): SupabaseConfig {
  const url = env.VITE_SUPABASE_URL?.trim()
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url) throw new Error('Missing VITE_SUPABASE_URL (see .env.example)')
  if (!anonKey) throw new Error('Missing VITE_SUPABASE_ANON_KEY (see .env.example)')
  try {
    new URL(url)
  } catch {
    throw new Error(`VITE_SUPABASE_URL is not a valid URL: ${url}`)
  }
  return { url, anonKey }
}
