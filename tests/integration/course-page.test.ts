// ai-assisted: S-06, runs the course page's own queries as a signed-in student.
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fetchCourses, fetchMaterials } from '../../src/courses/queries'
import { anonKey, hasLocalSupabase, LOCAL_JOIN_CODE, serviceKey, url } from './local-supabase'

const newClient = (key: string) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

describe.skipIf(!hasLocalSupabase)('course page queries', () => {
  let admin: SupabaseClient
  let student: SupabaseClient
  let studentId = ''
  let courseId = ''
  let otherCourseId = ''

  beforeAll(async () => {
    admin = newClient(serviceKey)
    student = newClient(anonKey)
    const credentials = { email: `course-${randomUUID()}@example.test`, password: randomUUID() }
    const user = await admin.auth.admin.createUser({
      ...credentials,
      email_confirm: true,
      user_metadata: { join_code: LOCAL_JOIN_CODE, display_name: 'משתמש בדיקה' },
    })
    if (user.error) throw user.error
    studentId = user.data.user.id
    const signIn = await student.auth.signInWithPassword(credentials)
    if (signIn.error) throw signIn.error

    const courses = await admin
      .from('courses')
      .insert([1, 2].map((n) => ({ code: `P-${randomUUID().slice(0, 8)}`, name: `קורס עמוד ${n}` })))
      .select('id')
    if (courses.error) throw courses.error
    ;[courseId, otherCourseId] = courses.data.map(({ id }) => id as string)

    const row = (title: string, overrides: Record<string, unknown> = {}) => ({
      course_id: courseId,
      uploaded_by: null,
      kind: 'exam',
      title,
      year: 2025,
      file_path: `test/${randomUUID()}.pdf`,
      status: 'approved',
      reviewed_at: new Date().toISOString(),
      ...overrides,
    })
    const pending = { status: 'pending', reviewed_at: null }
    const materials = await admin.from('materials').insert([
      row('ישן', { year: 2020 }),
      row('ב חדש'),
      row('א חדש', { kind: 'summary' }),
      row('ממתין של אחר', pending),
      row('ממתין שלי', { ...pending, uploaded_by: studentId, year: 2026 }),
      row('בקורס אחר', { course_id: otherCourseId }),
    ])
    if (materials.error) throw materials.error
  }, 60000)

  afterAll(async () => {
    const ids = [courseId, otherCourseId].filter(Boolean)
    if (ids.length) {
      await admin.from('materials').delete().in('course_id', ids)
      await admin.from('courses').delete().in('id', ids)
    }
    if (studentId) await admin.auth.admin.deleteUser(studentId)
  })

  it('lists the courses', async () => {
    const ids = (await fetchCourses(student)).map(({ id }) => id)
    expect(ids).toEqual(expect.arrayContaining([courseId, otherCourseId]))
  })

  it("returns one course's visible material, newest first", async () => {
    const materials = await fetchMaterials(student, courseId)
    expect(materials.map(({ title, status }) => [title, status])).toEqual([
      ['ממתין שלי', 'pending'],
      ['א חדש', 'approved'],
      ['ב חדש', 'approved'],
      ['ישן', 'approved'],
    ])
  })

  it('returns nothing to a visitor who is not signed in', async () => {
    await expect(fetchMaterials(newClient(anonKey), courseId)).rejects.toMatchObject({ code: '42501' })
  })
})
