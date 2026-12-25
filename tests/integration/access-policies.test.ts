// ai-assisted: I-05, checks what each kind of user can do, and mostly what they cannot.
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { anonKey, hasLocalSupabase, LOCAL_JOIN_CODE, serviceKey, url } from './local-supabase'

// Postgres reports both a missing grant and a broken insert/update policy with this code.
const PERMISSION_DENIED = '42501'

const newClient = (key: string) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

interface TestUser {
  id: string
  client: SupabaseClient
}

describe.skipIf(!hasLocalSupabase)('access policies', () => {
  let admin: SupabaseClient
  let uploader: TestUser
  let otherStudent: TestUser
  let lecturer: TestUser
  let otherLecturer: TestUser
  let courseId = ''
  let pendingId = ''
  const userIds: string[] = []
  const courseIds: string[] = []

  async function addUser(): Promise<TestUser> {
    const email = `rls-${randomUUID()}@example.test`
    const password = randomUUID()
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { join_code: LOCAL_JOIN_CODE, display_name: 'משתמש בדיקה' },
    })
    if (error) throw error
    userIds.push(data.user.id)
    const client = newClient(anonKey)
    const signIn = await client.auth.signInWithPassword({ email, password })
    if (signIn.error) throw signIn.error
    return { id: data.user.id, client }
  }

  async function addCourse(lecturerId: string): Promise<string> {
    const course = await admin
      .from('courses')
      .insert({ code: `R-${randomUUID().slice(0, 8)}`, name: 'קורס הרשאות' })
      .select('id')
      .single()
    if (course.error) throw course.error
    courseIds.push(course.data.id)
    const role = await admin.from('profiles').update({ role: 'lecturer' }).eq('id', lecturerId)
    if (role.error) throw role.error
    const link = await admin
      .from('course_lecturers')
      .insert({ course_id: course.data.id, lecturer_id: lecturerId })
    if (link.error) throw link.error
    return course.data.id
  }

  const material = (overrides: Record<string, unknown> = {}) => ({
    course_id: courseId,
    uploaded_by: uploader.id,
    kind: 'exam',
    title: 'מבחן לדוגמה',
    year: 2026,
    file_path: `${uploader.id}/${randomUUID()}.pdf`,
    ...overrides,
  })

  async function canSee(user: TestUser, id: string) {
    const { data, error } = await user.client.from('materials').select('id').eq('id', id)
    expect(error).toBeNull()
    return data!.length === 1
  }

  async function stored(id: string) {
    const { data, error } = await admin
      .from('materials')
      .select('status, reviewed_by, reviewed_at')
      .eq('id', id)
      .single()
    if (error) throw error
    return data
  }

  beforeAll(async () => {
    admin = newClient(serviceKey)
    ;[uploader, otherStudent, lecturer, otherLecturer] = await Promise.all([
      addUser(),
      addUser(),
      addUser(),
      addUser(),
    ])
    courseId = await addCourse(lecturer.id)
    await addCourse(otherLecturer.id)
  }, 60000)

  beforeEach(async () => {
    const { data, error } = await uploader.client
      .from('materials')
      .insert(material())
      .select('id, status')
      .single()
    if (error) throw error
    expect(data.status).toBe('pending')
    pendingId = data.id
  })

  afterAll(async () => {
    if (courseIds.length) {
      await admin.from('materials').delete().in('course_id', courseIds)
      await admin.from('courses').delete().in('id', courseIds)
    }
    for (const id of userIds) await admin.auth.admin.deleteUser(id)
  })

  describe('reading', () => {
    it('shows pending material only to its uploader and the course lecturer', async () => {
      expect(await canSee(uploader, pendingId)).toBe(true)
      expect(await canSee(lecturer, pendingId)).toBe(true)
      expect(await canSee(otherStudent, pendingId)).toBe(false)
      expect(await canSee(otherLecturer, pendingId)).toBe(false)
    })

    it('shows courses to every signed-in user', async () => {
      const { data } = await otherStudent.client.from('courses').select('id').eq('id', courseId)
      expect(data).toHaveLength(1)
    })

    it('shows a user only their own profile', async () => {
      const { data } = await uploader.client.from('profiles').select('id')
      expect(data).toEqual([{ id: uploader.id }])
    })

    it('shows a lecturer only their own courses list', async () => {
      const { data } = await lecturer.client.from('course_lecturers').select('*')
      expect(data).toEqual([{ course_id: courseId, lecturer_id: lecturer.id }])
      const student = await uploader.client.from('course_lecturers').select('*')
      expect(student.data).toEqual([])
    })
  })

  describe('uploading', () => {
    it('rejects an upload in another user’s name', async () => {
      const { error } = await otherStudent.client.from('materials').insert(material())
      expect(error?.code).toBe(PERMISSION_DENIED)
    })

    it('rejects an upload that is already approved', async () => {
      const { error } = await uploader.client
        .from('materials')
        .insert(material({ status: 'approved', reviewed_at: new Date().toISOString() }))
      expect(error?.code).toBe(PERMISSION_DENIED)
    })

    it('rejects an upload by a visitor who is not signed in', async () => {
      const { error } = await newClient(anonKey).from('materials').insert(material())
      expect(error?.code).toBe(PERMISSION_DENIED)
    })
  })

  describe('approving', () => {
    it('publishes material the course lecturer approved, and records who approved it', async () => {
      const { error } = await lecturer.client
        .from('materials')
        .update({ status: 'approved' })
        .eq('id', pendingId)
      expect(error).toBeNull()
      const row = await stored(pendingId)
      expect(row).toMatchObject({ status: 'approved', reviewed_by: lecturer.id })
      expect(row.reviewed_at).not.toBeNull()
      expect(await canSee(otherStudent, pendingId)).toBe(true)
    })

    it('keeps rejected material hidden from other students', async () => {
      const { error } = await lecturer.client
        .from('materials')
        .update({ status: 'rejected' })
        .eq('id', pendingId)
      expect(error).toBeNull()
      expect(await canSee(uploader, pendingId)).toBe(true)
      expect(await canSee(otherStudent, pendingId)).toBe(false)
    })

    it('does not let the uploader, another student or another lecturer approve', async () => {
      for (const user of [uploader, otherStudent, otherLecturer]) {
        // Rows outside the policy are skipped without an error, so check what is stored.
        await user.client.from('materials').update({ status: 'approved' }).eq('id', pendingId)
        expect((await stored(pendingId)).status).toBe('pending')
      }
    })

    it('does not let a lecturer sign a decision as someone else', async () => {
      const { error } = await lecturer.client
        .from('materials')
        .update({ status: 'approved', reviewed_by: otherLecturer.id })
        .eq('id', pendingId)
      expect(error?.code).toBe(PERMISSION_DENIED)
    })

    it('does not let a lecturer change the material itself', async () => {
      const { error } = await lecturer.client
        .from('materials')
        .update({ title: 'כותרת אחרת' })
        .eq('id', pendingId)
      expect(error?.code).toBe(PERMISSION_DENIED)
    })

    it('lets the team approve by hand by changing only the status', async () => {
      const { error } = await admin
        .from('materials')
        .update({ status: 'approved' })
        .eq('id', pendingId)
      expect(error).toBeNull()
      expect((await stored(pendingId)).reviewed_at).not.toBeNull()
    })
  })

  describe('changes nobody may make from the app', () => {
    it('does not let users change a role, not even their own', async () => {
      const { error } = await uploader.client
        .from('profiles')
        .update({ role: 'lecturer' })
        .eq('id', uploader.id)
      expect(error?.code).toBe(PERMISSION_DENIED)
    })

    it('does not let a student add themselves as a course lecturer', async () => {
      const { error } = await uploader.client
        .from('course_lecturers')
        .insert({ course_id: courseId, lecturer_id: uploader.id })
      expect(error?.code).toBe(PERMISSION_DENIED)
    })

    it('does not let users add courses or delete material', async () => {
      const course = await lecturer.client.from('courses').insert({ code: 'X-1', name: 'קורס' })
      expect(course.error?.code).toBe(PERMISSION_DENIED)
      const removed = await uploader.client.from('materials').delete().eq('id', pendingId)
      expect(removed.error?.code).toBe(PERMISSION_DENIED)
    })
  })
})
