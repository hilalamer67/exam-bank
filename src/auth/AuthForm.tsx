// ai-assisted: S-01, sign-in and sign-up with a join code.
import { useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { authErrorMessage, type AuthMode } from './authErrors'

const TEXT = {
  signIn: { title: 'התחברות', submit: 'התחברות', question: 'אין לך חשבון?', switchTo: 'הרשמה' },
  signUp: { title: 'הרשמה', submit: 'יצירת חשבון', question: 'כבר יש לך חשבון?', switchTo: 'התחברות' },
}

export function AuthForm({ client }: { client: SupabaseClient }) {
  const [mode, setMode] = useState<AuthMode>('signIn')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const text = TEXT[mode]

  function switchMode() {
    setMode(mode === 'signIn' ? 'signUp' : 'signIn')
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '')
    const credentials = { email: field('email').trim(), password: field('password') }

    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (mode === 'signIn') {
        const result = await client.auth.signInWithPassword(credentials)
        if (result.error) setError(authErrorMessage(result.error, mode))
      } else {
        const result = await client.auth.signUp({
          ...credentials,
          options: {
            data: { display_name: field('displayName').trim(), join_code: field('joinCode').trim() },
          },
        })
        if (result.error) setError(authErrorMessage(result.error, mode))
        else if (!result.data.session) setNotice('שלחנו לך מייל. לחצו על הקישור שבו כדי לסיים את ההרשמה.')
      }
    } catch {
      setError(authErrorMessage({}, mode))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card" aria-labelledby="auth-title">
      <h2 id="auth-title">{text.title}</h2>
      <form onSubmit={submit}>
        {mode === 'signUp' && (
          <label>
            שם תצוגה
            <input name="displayName" autoComplete="nickname" maxLength={80} pattern=".*\S.*" required />
          </label>
        )}
        <label>
          מייל
          <input name="email" type="email" autoComplete="email" dir="ltr" required />
        </label>
        <label>
          סיסמה
          <input
            name="password"
            type="password"
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            dir="ltr"
            minLength={mode === 'signUp' ? 8 : undefined}
            aria-describedby={mode === 'signUp' ? 'password-hint' : undefined}
            required
          />
        </label>
        {mode === 'signUp' && (
          <>
            <p id="password-hint" className="hint">לפחות 8 תווים</p>
            <label>
              קוד הצטרפות
              <input name="joinCode" autoComplete="off" dir="ltr" required />
            </label>
          </>
        )}
        {error && <p role="alert" className="error">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button type="submit" disabled={busy}>{busy ? 'רגע...' : text.submit}</button>
      </form>
      <p>
        {text.question}{' '}
        <button type="button" className="link" onClick={switchMode} disabled={busy}>{text.switchTo}</button>
      </p>
    </section>
  )
}
