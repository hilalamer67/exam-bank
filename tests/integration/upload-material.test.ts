// ai-assisted: T-03c, a real upload with the app's own function, as a signed-in student.
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fetchMaterials } from '../../src/courses/queries'
import { uploadMaterial } from '../../src/upload/uploadMaterial'
import { anonKey, hasLocalSupabase, LOCAL_JOIN_CODE, serviceKey, url } from './local-supabase'

const CONTENT = '%PDF-1.4 example only'

const newClient = (key: string) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

describe.skipIf(!hasLocalSupabase)('uploading a material', () => {
  let admin: SupabaseClient
  let student: SupabaseClient
  let studentId = ''
  let courseId = ''

  beforeAll(async () => {
    admin = newClient(serviceKey)
    student = newClient(anonKey)
    const credentials = { email: `upload-${randomUUID()}@example.test`, password: randomUUID() }
    const user = await admin.auth.admin.createUser({
      ...credentials,
      email_confirm: true,
      user_metadata: { join_code: LOCAL_JOIN_CODE, display_name: 'משתמש בדיקה' },
    })
    if (user.error) throw user.error
    studentId = user.data.user.id
    const signIn = await student.auth.signInWithPassword(credentials)
    if (signIn.error) throw signIn.error

    const course = await admin
      .from('courses')
      .insert({ code: `U-${randomUUID().slice(0, 8)}`, name: 'קורס העלאה' })
      .select('id')
      .single()
    if (course.error) throw course.error
    courseId = course.data.id
  }, 60000)

  afterAll(async () => {
    if (courseId) {
      const { data } = await admin.from('materials').select('file_path').eq('course_id', courseId)
      if (data?.length) await admin.storage.from('materials').remove(data.map((row) => row.file_path))
      await admin.from('materials').delete().eq('course_id', courseId)
      await admin.from('courses').delete().eq('id', courseId)
    }
    if (studentId) await admin.auth.admin.deleteUser(studentId)
  })

  it.each([
    ['a PDF', 'application/pdf'],
    ['a PDF whose type the browser does not know', ''],
  ])('stores %s as pending', async (title, type) => {
    const file = new File([CONTENT], 'example.pdf', { type })
    await uploadMaterial(student, { courseId, kind: 'summary', title, year: 2026, file })

    const saved = (await fetchMaterials(student, courseId)).find((row) => row.title === title)
    expect(saved).toMatchObject({ kind: 'summary', year: 2026, status: 'pending' })
    const stored = await student.storage.from('materials').download(saved!.file_path)
    expect(stored.error).toBeNull()
    expect(await stored.data!.text()).toBe(CONTENT)
  })
})
