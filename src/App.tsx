// ai-assisted: app shell. Shows the sign-in screen until there is a session (S-01).
import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AuthForm } from './auth/AuthForm'
import { useSession } from './auth/useSession'

export default function App({ client }: { client: SupabaseClient }) {
  const session = useSession(client)
  const [signOutFailed, setSignOutFailed] = useState(false)

  async function signOut() {
    const { error } = await client.auth.signOut({ scope: 'local' })
    setSignOutFailed(Boolean(error))
  }

  return (
    <main>
      <h1>מאגר מבחנים וסיכומים</h1>
      {session === undefined && <p role="status">טוען...</p>}
      {session === null && <AuthForm client={client} />}
      {session && (
        <section className="card">
          <p>שלום, {session.user.user_metadata.display_name || session.user.email}</p>
          <button type="button" onClick={signOut}>התנתקות</button>
          {signOutFailed && <p role="alert" className="error">ההתנתקות נכשלה. נסו שוב.</p>}
        </section>
      )}
    </main>
  )
}
