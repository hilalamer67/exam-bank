// ai-assisted: I-06, the main path: sign up, upload, wait, approve, find and open.
import { randomUUID } from 'node:crypto'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { hasLocalSupabase, LOCAL_JOIN_CODE, serviceKey, url } from '../integration/local-supabase'

test.skip(!hasLocalSupabase, 'needs a local Supabase')

const id = randomUUID().slice(0, 8)
const COURSE = `קורס E2E ${id}`
const TITLE = `סיכום קנבן ${id}`
const PDF = Buffer.from('%PDF-1.4 example only')

let admin: SupabaseClient
let courseId = ''
const emails: string[] = []

function newUser(name: string) {
  const user = { name, email: `e2e-${name}-${randomUUID()}@example.test`, password: randomUUID() }
  emails.push(user.email)
  return user
}

// Users who are not the point of the test are created directly.
async function createUser(name: string) {
  const user = newUser(name)
  const { data, error } = await admin.auth.admin.createUser({
    email: user.email,
    password: user.password,
    email_confirm: true,
    user_metadata: { join_code: LOCAL_JOIN_CODE, display_name: name },
  })
  if (error) throw error
  return { ...user, id: data.user.id }
}

async function openSignedIn(browser: Browser, user: { email: string; password: string }) {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/')
  await page.getByLabel('מייל').fill(user.email)
  await page.getByLabel('סיסמה').fill(user.password)
  await page.getByRole('button', { name: 'התחברות' }).click()
  await expect(page.getByRole('button', { name: 'התנתקות' })).toBeVisible()
  return page
}

const chooseCourse = (page: Page) => page.getByLabel('קורס').first().selectOption(courseId)

test.beforeAll(async () => {
  admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await admin.from('courses').insert({ code: `E-${id}`, name: COURSE }).select('id').single()
  if (error) throw error
  courseId = data.id
})

test.afterAll(async () => {
  if (courseId) {
    const { data } = await admin.from('materials').select('file_path').eq('course_id', courseId)
    if (data?.length) await admin.storage.from('materials').remove(data.map((row) => row.file_path))
    await admin.from('materials').delete().eq('course_id', courseId)
    await admin.from('courses').delete().eq('id', courseId)
  }
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 })
  for (const user of data.users) {
    if (user.email && emails.includes(user.email)) await admin.auth.admin.deleteUser(user.id)
  }
})

test('a student uploads, a lecturer approves, and another student opens the file', async ({ page, browser }) => {
  const uploader = newUser('uploader')
  const lecturer = await createUser('lecturer')
  const reader = await createUser('reader')
  const link = await admin.from('course_lecturers').insert({ course_id: courseId, lecturer_id: lecturer.id })
  if (link.error) throw link.error

  await test.step('sign up with the join code', async () => {
    await page.goto('/')
    await page.getByRole('button', { name: 'הרשמה' }).click()
    await page.getByLabel('שם תצוגה').fill(uploader.name)
    await page.getByLabel('מייל').fill(uploader.email)
    await page.getByLabel('סיסמה').fill(uploader.password)
    await page.getByLabel('קוד הצטרפות').fill(LOCAL_JOIN_CODE)
    await page.getByRole('button', { name: 'יצירת חשבון' }).click()
    await expect(page.getByText(`שלום, ${uploader.name}`)).toBeVisible()
  })

  await test.step('upload a summary, which waits for approval', async () => {
    await chooseCourse(page)
    await page.getByRole('button', { name: 'העלאת חומר' }).click()
    const form = page.getByRole('region', { name: 'העלאת חומר' })
    await form.getByLabel('סוג').selectOption('summary')
    await form.getByLabel('כותרת').fill(TITLE)
    await form.getByLabel('שנה').fill('2026')
    await form.getByLabel('קובץ PDF').setInputFiles({ name: 'kanban.pdf', mimeType: 'application/pdf', buffer: PDF })
    await form.getByRole('button', { name: 'העלאה' }).click()
    await expect(form.getByRole('status')).toHaveText('החומר הועלה וממתין לאישור.')
    await expect(page.getByRole('listitem').filter({ hasText: TITLE })).toContainText('ממתין לאישור')
  })

  const readerPage = await openSignedIn(browser, reader)
  await test.step('another student does not see it yet', async () => {
    await chooseCourse(readerPage)
    await expect(readerPage.getByText('עדיין אין סיכומים בקורס הזה.')).toBeVisible()
    await expect(readerPage.getByText(TITLE)).toHaveCount(0)
  })

  await test.step('the lecturer approves it', async () => {
    const lecturerPage = await openSignedIn(browser, lecturer)
    await lecturerPage.getByRole('button', { name: `אישור: ${TITLE}` }).click()
    await expect(lecturerPage.getByText(`${TITLE}: אושר ופורסם`)).toBeVisible()
  })

  await test.step('the other student filters, finds it and opens the file', async () => {
    await readerPage.reload()
    await chooseCourse(readerPage)
    await readerPage.getByLabel('סוג').selectOption('summary')
    await readerPage.getByLabel('שנה').selectOption('2026')
    const file = readerPage.context().waitForEvent('response', (response) => response.url().includes('/object/sign/materials/') && response.request().method() === 'GET')
    await readerPage.getByRole('button', { name: TITLE }).click()
    const response = await file
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toContain('application/pdf')
  })
})
