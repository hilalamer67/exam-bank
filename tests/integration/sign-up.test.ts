// ai-assisted: S-01, the database lets in only people who hold the join code.
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { anonKey, hasLocalSupabase, LOCAL_JOIN_CODE, serviceKey, url } from './local-supabase'

const newClient = (key: string) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

describe.skipIf(!hasLocalSupabase)('sign-up with a join code', () => {
  let admin: SupabaseClient
  const created: string[] = []
  const password = randomUUID()
  const newEmail = () => `signup-${randomUUID()}@example.test`

  async function signUp(data: Record<string, unknown>, email = newEmail()) {
    const client = newClient(anonKey)
    const result = await client.auth.signUp({ email, password, options: { data } })
    if (result.data.user) created.push(result.data.user.id)
    return { client, email, ...result }
  }

  beforeAll(() => {
    admin = newClient(serviceKey)
  })

  afterAll(async () => {
    for (const id of created) await admin.auth.admin.deleteUser(id)
  })

  it.each([
    ['no code', {}],
    ['a wrong code', { join_code: 'not-the-code' }],
    ['an empty code', { join_code: '' }],
  ])('rejects %s and creates no account', async (_name, data) => {
    const { email, error } = await signUp({ display_name: 'בדיקה', ...data })
    expect(error?.status).toBe(500)
    expect(error?.message).toBe('Database error saving new user')

    const signIn = await newClient(anonKey).auth.signInWithPassword({ email, password })
    expect(signIn.error?.code).toBe('invalid_credentials')
  })

  it('creates a student profile, even if the user asks to be a lecturer', async () => {
    const { data, error } = await signUp({
      join_code: LOCAL_JOIN_CODE,
      display_name: '  נועה  ',
      role: 'lecturer',
    })
    expect(error).toBeNull()

    const profile = await admin
      .from('profiles')
      .select('display_name, role')
      .eq('id', data.user!.id)
      .single()
    expect(profile.data).toEqual({ display_name: 'נועה', role: 'student' })
  })

  it('lets the new user sign in and does not keep the code on the account', async () => {
    const { email, data, client } = await signUp({ join_code: LOCAL_JOIN_CODE, display_name: 'דנה' })
    // Trying to put it back does not work either.
    await client.auth.updateUser({ data: { join_code: LOCAL_JOIN_CODE } })

    const signIn = await newClient(anonKey).auth.signInWithPassword({ email, password })
    expect(signIn.error).toBeNull()
    expect(signIn.data.user?.id).toBe(data.user!.id)
    expect(signIn.data.user?.user_metadata).not.toHaveProperty('join_code')
  })

  it('does not expose the join code through the API', async () => {
    const { client } = await signUp({ join_code: LOCAL_JOIN_CODE, display_name: 'רון' })
    const { data, error } = await client.schema('private').from('join_code').select('*')
    expect(error).not.toBeNull()
    expect(data).toBeNull()
  })
})
