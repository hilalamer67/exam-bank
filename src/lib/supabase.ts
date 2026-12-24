// ai-assisted: single shared Supabase client for the app.
import { createClient } from '@supabase/supabase-js'
import { readSupabaseConfig } from './config'

const { url, anonKey } = readSupabaseConfig(import.meta.env)

export const supabase = createClient(url, anonKey)
