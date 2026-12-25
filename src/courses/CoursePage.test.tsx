// ai-assisted: S-06 and S-07, the course page. The queries are replaced; they are checked against
// a real database in tests/integration/course-page.test.ts.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CoursePage } from './CoursePage'
import { openInNewTab } from './openFile'
import { fetchCourses, fetchFileUrl, fetchMaterials, type Material } from './queries'

vi.mock('./queries')
vi.mock('./openFile')

const client = {} as SupabaseClient
const material = (overrides: Partial<Material>): Material => ({
  id: crypto.randomUUID(),
  kind: 'exam',
  title: 'מבחן',
  year: 2026,
  status: 'approved',
  file_path: 'user/file.pdf',
  ...overrides,
})

beforeEach(() => {
  vi.mocked(fetchCourses).mockResolvedValue([
    { id: 'c1', code: '101', name: 'אלגוריתמים' },
    { id: 'c2', code: '102', name: 'מסדי נתונים' },
  ])
  vi.mocked(fetchMaterials).mockResolvedValue([])
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

async function choose(id: string) {
  fireEvent.change(await screen.findByLabelText('קורס'), { target: { value: id } })
}

describe('CoursePage', () => {
  it('shows exams and summaries of the chosen course in separate sections', async () => {
    vi.mocked(fetchMaterials).mockResolvedValue([
      material({ title: 'מועד א', year: 2025 }),
      material({ title: 'סיכום הרצאות', kind: 'summary' }),
    ])
    render(<CoursePage client={client} />)
    await choose('c1')

    const exams = within(await screen.findByRole('region', { name: 'מבחנים' }))
    const summaries = within(screen.getByRole('region', { name: 'סיכומים' }))
    expect(exams.getByRole('listitem')).toHaveTextContent(/מועד א.*2025/)
    expect(summaries.getByRole('listitem')).toHaveTextContent('סיכום הרצאות')
    expect(fetchMaterials).toHaveBeenCalledWith(client, 'c1')
  })

  it('marks only material that is not approved', async () => {
    vi.mocked(fetchMaterials).mockResolvedValue([
      material({ title: 'א' }),
      material({ title: 'ב', status: 'pending' }),
      material({ title: 'ג', status: 'rejected' }),
    ])
    render(<CoursePage client={client} />)
    await choose('c1')
    const [approved, pending, rejected] = await screen.findAllByRole('listitem')
    expect(approved).not.toHaveTextContent(/אישור|אושר/)
    expect(pending).toHaveTextContent('ממתין לאישור')
    expect(rejected).toHaveTextContent('לא אושר')
  })

  it('opens the file of the clicked material', async () => {
    vi.mocked(fetchMaterials).mockResolvedValue([
      material({ title: 'א', file_path: 'user/a.pdf' }),
      material({ title: 'ב', file_path: 'user/b.pdf' }),
    ])
    vi.mocked(fetchFileUrl).mockResolvedValue('https://files.test/b')
    vi.mocked(openInNewTab).mockImplementation(async (getUrl) => void (await getUrl()))
    render(<CoursePage client={client} />)
    await choose('c1')
    fireEvent.click(await screen.findByRole('button', { name: 'ב' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'ב' })).toBeEnabled())
    expect(fetchFileUrl).toHaveBeenCalledExactlyOnceWith(client, 'user/b.pdf')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('explains when a file does not open, and lets the user try again', async () => {
    vi.mocked(fetchMaterials).mockResolvedValue([material({ title: 'א' })])
    vi.mocked(openInNewTab).mockRejectedValueOnce(new Error('offline'))
    render(<CoursePage client={client} />)
    await choose('c1')
    fireEvent.click(await screen.findByRole('button', { name: 'א' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו לפתוח את הקובץ')
    fireEvent.click(screen.getByRole('button', { name: 'א' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('says when a course has no material', async () => {
    render(<CoursePage client={client} />)
    await choose('c1')
    expect(await screen.findByText('עדיין אין מבחנים בקורס הזה.')).toBeInTheDocument()
    expect(screen.getByText('עדיין אין סיכומים בקורס הזה.')).toBeInTheDocument()
  })

  it('says when there are no courses', async () => {
    vi.mocked(fetchCourses).mockResolvedValue([])
    render(<CoursePage client={client} />)
    expect(await screen.findByText('עדיין אין קורסים במאגר.')).toBeInTheDocument()
  })

  it('recovers when loading courses or material fails', async () => {
    vi.mocked(fetchCourses).mockRejectedValueOnce(new Error('offline'))
    vi.mocked(fetchMaterials).mockRejectedValueOnce(new Error('offline'))
    render(<CoursePage client={client} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו לטעון את הקורסים')
    fireEvent.click(screen.getByRole('button', { name: 'לנסות שוב' }))
    await choose('c1')
    expect(await screen.findByRole('alert')).toHaveTextContent('לא הצלחנו לטעון את החומרים')
    fireEvent.click(screen.getByRole('button', { name: 'לנסות שוב' }))
    expect(await screen.findByRole('region', { name: 'מבחנים' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('ignores a slow answer for a course that is no longer chosen', async () => {
    let answerFirst: (materials: Material[]) => void = () => {}
    vi.mocked(fetchMaterials).mockImplementation((_client, courseId) =>
      courseId === 'c1'
        ? new Promise((resolve) => { answerFirst = resolve })
        : Promise.resolve([material({ title: 'של הקורס השני' })]),
    )
    render(<CoursePage client={client} />)
    await choose('c1')
    await choose('c2')
    await screen.findByText('של הקורס השני')
    await act(async () => answerFirst([material({ title: 'של הקורס הראשון' })]))
    expect(screen.queryByText('של הקורס הראשון')).not.toBeInTheDocument()
    expect(screen.getByText('של הקורס השני')).toBeInTheDocument()
  })
})
