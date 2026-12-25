// ai-assisted: S-01, the screens a user sees. Supabase is replaced by a fake client.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

afterEach(cleanup)

type SessionListener = (event: string, session: unknown) => void

function setup(initialSession: unknown = null, { loading = false } = {}) {
  let notify: SessionListener = () => {}
  const auth = {
    onAuthStateChange: vi.fn((listener: SessionListener) => {
      notify = listener
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    }),
    signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: null }),
    signUp: vi.fn().mockResolvedValue({ data: { session: {} }, error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  }
  // No courses: the course page has its own tests.
  const from = () => ({ select: () => ({ order: async () => ({ data: [], error: null }) }) })
  render(<App client={{ auth, from } as unknown as SupabaseClient} />)
  const setSession = (session: unknown) => act(() => notify('TEST', session))
  if (!loading) setSession(initialSession)
  return { auth, setSession }
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

function fillSignUp() {
  press('הרשמה')
  type('שם תצוגה', ' נועה ')
  type('מייל', 'noa@example.test')
  type('סיסמה', 'long-password')
  type('קוד הצטרפות', ' some-code ')
  press('יצירת חשבון')
}

describe('App', () => {
  it('shows loading until the session is known', () => {
    setup(null, { loading: true })
    expect(screen.getByRole('status')).toHaveTextContent('טוען')
    expect(screen.queryByLabelText('מייל')).not.toBeInTheDocument()
  })

  it('signs in with email and password', async () => {
    const { auth } = setup()
    type('מייל', 'noa@example.test')
    type('סיסמה', 'long-password')
    press('התחברות')
    await waitFor(() =>
      expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'noa@example.test', password: 'long-password' }),
    )
  })

  it('explains wrong credentials', async () => {
    const { auth } = setup()
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: 'invalid_credentials' } })
    type('מייל', 'noa@example.test')
    type('סיסמה', 'wrong')
    press('התחברות')
    expect(await screen.findByRole('alert')).toHaveTextContent('המייל או הסיסמה שגויים')
  })

  it('sends the join code and display name when signing up', async () => {
    const { auth } = setup()
    fillSignUp()
    await waitFor(() =>
      expect(auth.signUp).toHaveBeenCalledWith({
        email: 'noa@example.test',
        password: 'long-password',
        options: { data: { display_name: 'נועה', join_code: 'some-code' } },
      }),
    )
  })

  it('points to the join code when the database rejects the sign-up', async () => {
    const { auth } = setup()
    auth.signUp.mockResolvedValue({ data: {}, error: { status: 500, code: undefined } })
    fillSignUp()
    expect(await screen.findByRole('alert')).toHaveTextContent('קוד ההצטרפות')
  })

  it('asks to confirm the email when there is no session yet', async () => {
    const { auth } = setup()
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null })
    fillSignUp()
    expect(await screen.findByRole('status')).toHaveTextContent('שלחנו לך מייל')
  })

  it('recovers when the network fails', async () => {
    const { auth } = setup()
    auth.signInWithPassword.mockRejectedValue(new Error('offline'))
    type('מייל', 'noa@example.test')
    type('סיסמה', 'long-password')
    press('התחברות')
    expect(await screen.findByRole('alert')).toHaveTextContent('בדקו את החיבור')
    expect(screen.getByRole('button', { name: 'התחברות' })).toBeEnabled()
  })

  it('greets a signed-in user and signs out', async () => {
    const { auth, setSession } = setup({ user: { email: 'noa@example.test', user_metadata: { display_name: 'נועה' } } })
    expect(screen.getByText('שלום, נועה')).toBeInTheDocument()
    expect(await screen.findByText('עדיין אין קורסים במאגר.')).toBeInTheDocument()
    press('התנתקות')
    await waitFor(() => expect(auth.signOut).toHaveBeenCalled())
    setSession(null)
    expect(screen.getByLabelText('מייל')).toBeInTheDocument()
  })
})
