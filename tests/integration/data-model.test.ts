// ai-assisted: I-04, checks the rules the database itself enforces on the core tables.
// Needs SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY of a LOCAL Supabase.
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
const anonKey = process.env.SUPABASE_ANON_KEY ?? ''
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

if (process.env.CI && (!anonKey || !serviceKey)) {
  throw new Error('Supabase keys are missing in CI: integration tests must not be skipped')
}

const isLocal = ['127.0.0.1', 'localhost'].includes(new URL(url).hostname)
if (serviceKey && !isLocal) {
  throw new Error('These tests write and delete data: run them only against a local Supabase')
}

// Postgres error codes
const CHECK_VIOLATION = '23514'
const UNIQUE_VIOLATION = '23505'
const FOREIGN_KEY_VIOLATION = '23503'
const PERMISSION_DENIED = '42501'

const newClient = (key: string) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

describe.skipIf(!anonKey || !serviceKey)('core tables', () => {
  let admin: SupabaseClient
  const password = randomUUID()
  const email = `student-${randomUUID()}@example.test`
  const courseCode = `T-${randomUUID().slice(0, 8)}`
  let userId = ''
  let courseId = ''

  const material = (overrides: Record<string, unknown> = {}) => ({
    course_id: courseId,
    uploaded_by: userId,
    kind: 'summary',
    title: 'סיכום לדוגמה',
    year: 2026,
    file_path: `test/${randomUUID()}.pdf`,
    ...overrides,
  })

  beforeAll(async () => {
    admin = newClient(serviceKey)
    const user = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (user.error) throw user.error
    userId = user.data.user.id

    const profile = await admin.from('profiles').insert({ id: userId, display_name: 'סטודנט בדיקה' })
    if (profile.error) throw profile.error

    const course = await admin
      .from('courses')
      .insert({ code: courseCode, name: 'קורס בדיקה' })
      .select('id')
      .single()
    if (course.error) throw course.error
    courseId = course.data.id
  })

  afterAll(async () => {
    if (courseId) {
      await admin.from('materials').delete().eq('course_id', courseId)
      await admin.from('courses').delete().eq('id', courseId)
    }
    if (userId) await admin.auth.admin.deleteUser(userId)
  })

  it('makes a new user a student', async () => {
    const { data, error } = await admin.from('profiles').select('role').eq('id', userId).single()
    expect(error).toBeNull()
    expect(data?.role).toBe('student')
  })

  it.each(['exam', 'summary'])('keeps a new %s pending until it is reviewed', async (kind) => {
    const { data, error } = await admin
      .from('materials')
      .insert(material({ kind }))
      .select('status, reviewed_at')
      .single()
    expect(error).toBeNull()
    expect(data).toEqual({ status: 'pending', reviewed_at: null })
  })

  it.each([
    ['an unknown kind', { kind: 'video' }],
    ['an unknown status', { status: 'published' }],
    ['a blank title', { title: '   ' }],
    ['an impossible year', { year: 1200 }],
    ['approval without a review time', { status: 'approved' }],
    ['a review time on pending material', { reviewed_at: new Date().toISOString() }],
  ])('rejects %s', async (_name, overrides) => {
    const { error } = await admin.from('materials').insert(material(overrides))
    expect(error?.code).toBe(CHECK_VIOLATION)
  })

  it('accepts approval that has a reviewer and a review time', async () => {
    const { error } = await admin.from('materials').insert(
      material({ status: 'approved', reviewed_by: userId, reviewed_at: new Date().toISOString() }),
    )
    expect(error).toBeNull()
  })

  it('rejects two materials that point to the same file', async () => {
    const file_path = `test/${randomUUID()}.pdf`
    const first = await admin.from('materials').insert(material({ file_path }))
    expect(first.error).toBeNull()
    const second = await admin.from('materials').insert(material({ file_path }))
    expect(second.error?.code).toBe(UNIQUE_VIOLATION)
  })

  it('rejects a duplicate course code', async () => {
    const { error } = await admin.from('courses').insert({ code: courseCode, name: 'קורס כפול' })
    expect(error?.code).toBe(UNIQUE_VIOLATION)
  })

  it('does not delete a course that still has material', async () => {
    const added = await admin.from('materials').insert(material())
    expect(added.error).toBeNull()
    const { error } = await admin.from('courses').delete().eq('id', courseId)
    expect(error?.code).toBe(FOREIGN_KEY_VIOLATION)
  })

  describe.each(['profiles', 'courses', 'course_lecturers', 'materials'])('%s', (table) => {
    it('is closed to visitors who are not signed in', async () => {
      const { error } = await newClient(anonKey).from(table).select('*')
      expect(error?.code).toBe(PERMISSION_DENIED)
    })
  })

  it('is closed to signed-in users until I-05 adds policies', async () => {
    const student = newClient(anonKey)
    const signIn = await student.auth.signInWithPassword({ email, password })
    expect(signIn.error).toBeNull()
    const { error } = await student.from('materials').select('*')
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})
