// ai-assisted: T-03a, checks who can upload and open the PDF files.
import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fetchFileUrl } from '../../src/courses/queries'
import { anonKey, hasLocalSupabase, LOCAL_JOIN_CODE, serviceKey, url } from './local-supabase'

const BUCKET = 'materials'
const MAX_BYTES = 20 * 1024 * 1024
const PDF = { contentType: 'application/pdf' }
const PERMISSION_DENIED = '42501'

const newClient = (key: string) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const pdf = (text = 'test') => new TextEncoder().encode(`%PDF-1.4 ${text}`)

interface TestUser {
  id: string
  client: SupabaseClient
}

describe.skipIf(!hasLocalSupabase)('material files', () => {
  let admin: SupabaseClient
  let uploader: TestUser
  let otherStudent: TestUser
  let lecturer: TestUser
  let courseId = ''
  const userIds: string[] = []
  const paths: string[] = []

  async function addUser(): Promise<TestUser> {
    const email = `files-${randomUUID()}@example.test`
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

  function newPath(user: TestUser) {
    const path = `${user.id}/${randomUUID()}.pdf`
    paths.push(path)
    return path
  }

  const addMaterial = (user: TestUser, file_path: string) =>
    user.client
      .from('materials')
      .insert({
        course_id: courseId,
        uploaded_by: user.id,
        kind: 'summary',
        title: 'סיכום לדוגמה',
        year: 2026,
        file_path,
      })
      .select('id')
      .single()

  async function uploadMaterial() {
    const path = newPath(uploader)
    const file = await uploader.client.storage.from(BUCKET).upload(path, pdf(), PDF)
    if (file.error) throw file.error
    const row = await addMaterial(uploader, path)
    if (row.error) throw row.error
    return { path, id: row.data.id as string }
  }

  // A signed link is how the app opens a private file (S-07).
  const canOpen = async (client: SupabaseClient, path: string) =>
    (await client.storage.from(BUCKET).createSignedUrl(path, 60)).error === null

  beforeAll(async () => {
    admin = newClient(serviceKey)
    ;[uploader, otherStudent, lecturer] = await Promise.all([addUser(), addUser(), addUser()])
    const course = await admin
      .from('courses')
      .insert({ code: `F-${randomUUID().slice(0, 8)}`, name: 'קורס קבצים' })
      .select('id')
      .single()
    if (course.error) throw course.error
    courseId = course.data.id
    const link = await admin
      .from('course_lecturers')
      .insert({ course_id: courseId, lecturer_id: lecturer.id })
    if (link.error) throw link.error
  }, 60000)

  afterAll(async () => {
    if (paths.length) await admin.storage.from(BUCKET).remove(paths)
    if (courseId) {
      await admin.from('materials').delete().eq('course_id', courseId)
      await admin.from('courses').delete().eq('id', courseId)
    }
    for (const id of userIds) await admin.auth.admin.deleteUser(id)
  })

  it('opens a pending file only for its uploader and the course lecturer', async () => {
    const { path } = await uploadMaterial()
    expect(await canOpen(uploader.client, path)).toBe(true)
    expect(await canOpen(lecturer.client, path)).toBe(true)
    expect(await canOpen(otherStudent.client, path)).toBe(false)
  })

  it('opens an approved file for every signed-in user, but not for visitors', async () => {
    const { path, id } = await uploadMaterial()
    const approved = await lecturer.client
      .from('materials')
      .update({ status: 'approved' })
      .eq('id', id)
    expect(approved.error).toBeNull()
    expect(await canOpen(otherStudent.client, path)).toBe(true)
    expect(await canOpen(newClient(anonKey), path)).toBe(false)
  })

  it('gives the app a link that returns the file itself', async () => {
    const { path } = await uploadMaterial()
    const response = await fetch(await fetchFileUrl(uploader.client, path))
    expect(response.headers.get('content-type')).toBe('application/pdf')
    expect(await response.text()).toBe('%PDF-1.4 test')
    await expect(fetchFileUrl(otherStudent.client, path)).rejects.toThrow()
  })

  it('has no public link', async () => {
    const { path } = await uploadMaterial()
    const { data } = uploader.client.storage.from(BUCKET).getPublicUrl(path)
    expect((await fetch(data.publicUrl)).ok).toBe(false)
  })

  it('rejects an upload to another user’s folder', async () => {
    const { error } = await otherStudent.client.storage
      .from(BUCKET)
      .upload(newPath(uploader), pdf(), PDF)
    expect(error?.message).toMatch(/row-level security/i)
  })

  it('rejects an upload by a visitor who is not signed in', async () => {
    const { error } = await newClient(anonKey).storage
      .from(BUCKET)
      .upload(newPath(uploader), pdf(), PDF)
    expect(error).not.toBeNull()
  })

  it('rejects a file that is not a PDF', async () => {
    const { error } = await uploader.client.storage
      .from(BUCKET)
      .upload(newPath(uploader), pdf(), { contentType: 'text/plain' })
    expect(error?.message).toMatch(/mime type/i)
  })

  it('rejects a file over 20MB', async () => {
    const { error } = await uploader.client.storage
      .from(BUCKET)
      .upload(newPath(uploader), new Uint8Array(MAX_BYTES + 1), PDF)
    expect(error?.message).toMatch(/size/i)
  })

  it('does not let the uploader replace or delete a file', async () => {
    const { path } = await uploadMaterial()
    const files = uploader.client.storage.from(BUCKET)
    const replaced = await files.upload(path, pdf('changed'), { ...PDF, upsert: true })
    expect(replaced.error).not.toBeNull()
    await files.remove([path])

    const stored = await admin.storage.from(BUCKET).download(path)
    expect(stored.error).toBeNull()
    expect(await stored.data!.text()).toBe('%PDF-1.4 test')
  })

  it('does not let a user add material that points to someone else’s file', async () => {
    const path = newPath(uploader)
    const file = await uploader.client.storage.from(BUCKET).upload(path, pdf(), PDF)
    expect(file.error).toBeNull()
    const { error } = await addMaterial(otherStudent, path)
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})
