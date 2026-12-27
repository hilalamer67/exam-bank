// ai-assisted: S-14, the review list and decision with the app's own functions, as real signed-in users.
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fetchFileUrl, fetchMaterials } from '../../src/courses/queries'
import { fetchPendingReview, removeMaterial, reviewMaterial, teachesCourse } from '../../src/review/reviewMaterials'
import { uploadMaterial } from '../../src/upload/uploadMaterial'
import { anonKey, hasLocalSupabase, LOCAL_JOIN_CODE, serviceKey, url } from './local-supabase'

const newClient = (key: string) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

describe.skipIf(!hasLocalSupabase)('reviewing material', () => {
  let admin: SupabaseClient
  let lecturer: SupabaseClient
  let uploader: SupabaseClient
  let student: SupabaseClient
  let taughtId = ''
  let otherId = ''
  const userIds: string[] = []

  async function addUser() {
    const credentials = { email: `review-${randomUUID()}@example.test`, password: randomUUID() }
    const user = await admin.auth.admin.createUser({
      ...credentials,
      email_confirm: true,
      user_metadata: { join_code: LOCAL_JOIN_CODE, display_name: 'משתמש בדיקה' },
    })
    if (user.error) throw user.error
    userIds.push(user.data.user.id)
    const client = newClient(anonKey)
    const signIn = await client.auth.signInWithPassword(credentials)
    if (signIn.error) throw signIn.error
    return client
  }

  async function addCourse(name: string): Promise<string> {
    const course = await admin
      .from('courses')
      .insert({ code: `V-${randomUUID().slice(0, 8)}`, name })
      .select('id')
      .single()
    if (course.error) throw course.error
    return course.data.id
  }

  const upload = (client: SupabaseClient, courseId: string, title: string) =>
    uploadMaterial(client, {
      courseId,
      kind: 'summary',
      title,
      year: 2026,
      file: new File(['%PDF-1.4 example only'], 'example.pdf', { type: 'application/pdf' }),
    })

  const waiting = async (title: string) =>
    (await fetchPendingReview(lecturer))!.find((row) => row.title === title)

  beforeAll(async () => {
    admin = newClient(serviceKey)
    lecturer = await addUser()
    uploader = await addUser()
    student = await addUser()
    taughtId = await addCourse('קורס שלי')
    otherId = await addCourse('קורס אחר')
    const link = await admin
      .from('course_lecturers')
      .insert({ course_id: taughtId, lecturer_id: userIds[0] })
    if (link.error) throw link.error
  }, 60000)

  afterAll(async () => {
    const courseIds = [taughtId, otherId].filter(Boolean)
    if (courseIds.length) {
      const { data } = await admin.from('materials').select('file_path').in('course_id', courseIds)
      if (data?.length) await admin.storage.from('materials').remove(data.map((row) => row.file_path))
      await admin.from('materials').delete().in('course_id', courseIds)
      await admin.from('courses').delete().in('id', courseIds)
    }
    for (const id of userIds) await admin.auth.admin.deleteUser(id)
  })

  it('has no review list for a student', async () => {
    expect(await fetchPendingReview(student)).toBeNull()
  })

  it('lists only courses the lecturer teaches, and lets them open the file', async () => {
    await upload(uploader, taughtId, 'לרשימה')
    await upload(lecturer, otherId, 'שלי בקורס אחר')
    const row = await waiting('לרשימה')
    expect(row?.courses.name).toBe('קורס שלי')
    expect(await waiting('שלי בקורס אחר')).toBeUndefined()
    const file = await fetch(await fetchFileUrl(lecturer, row!.file_path))
    expect(file.status).toBe(200)
  })

  it('publishes approved material to other students', async () => {
    await upload(uploader, taughtId, 'לאישור')
    const { id } = (await waiting('לאישור'))!
    expect(await reviewMaterial(lecturer, id, 'approved')).toBe(true)
    expect(await waiting('לאישור')).toBeUndefined()
    expect((await fetchMaterials(student, taughtId)).map((row) => row.id)).toContain(id)
  })

  it('keeps rejected material hidden, and does not overwrite an earlier decision', async () => {
    await upload(uploader, taughtId, 'לדחייה')
    const { id } = (await waiting('לדחייה'))!
    expect(await reviewMaterial(lecturer, id, 'rejected')).toBe(true)
    expect(await reviewMaterial(lecturer, id, 'approved')).toBe(false)
    expect((await fetchMaterials(student, taughtId)).map((row) => row.id)).not.toContain(id)
  })

  it('lets only the course lecturer take down approved material', async () => {
    await upload(uploader, taughtId, 'להסרה')
    const { id } = (await waiting('להסרה'))!
    expect(await removeMaterial(lecturer, id)).toBe(false) // still waiting, not approved
    await reviewMaterial(lecturer, id, 'approved')

    expect(await removeMaterial(student, id)).toBe(false)
    expect(await removeMaterial(uploader, id)).toBe(false)
    expect((await fetchMaterials(student, taughtId)).map((row) => row.id)).toContain(id)

    expect(await removeMaterial(lecturer, id)).toBe(true)
    expect((await fetchMaterials(student, taughtId)).map((row) => row.id)).not.toContain(id)
  })

  it('knows which courses a user teaches', async () => {
    expect(await teachesCourse(lecturer, taughtId)).toBe(true)
    expect(await teachesCourse(lecturer, otherId)).toBe(false)
    expect(await teachesCourse(student, taughtId)).toBe(false)
  })

  it('does not let the uploader approve their own material', async () => {
    await upload(uploader, taughtId, 'עצמי')
    const { id } = (await waiting('עצמי'))!
    expect(await reviewMaterial(uploader, id, 'approved')).toBe(false)
    expect(await waiting('עצמי')).toBeDefined()
  })
})
