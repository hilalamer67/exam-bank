// ai-assisted: S-01, follows the signed-in session. `undefined` means it is still loading.
import { useEffect, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'

export function useSession(client: SupabaseClient): Session | null | undefined {
  const [session, setSession] = useState<Session | null>()

  useEffect(() => {
    // Fires once with the stored session, then on every sign-in and sign-out.
    const { data } = client.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [client])

  return session
}
