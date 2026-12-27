// ai-assisted: S-06, S-07 and S-08, the course page. The queries are replaced; they are checked against
// a real database in tests/integration/course-page.test.ts.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CoursePage } from './CoursePage'
import { openInNewTab } from './openFile'
import { fetchPendingReview, removeMaterial, reviewMaterial, teachesCourse } from '../review/reviewMaterials'
import { fetchCourses, fetchFileUrl, fetchMaterials, type Material } from './queries'

vi.mock('./queries')
vi.mock('./openFile')
vi.mock('../upload/uploadMaterial')
vi.mock('../review/reviewMaterials')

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
  vi.mocked(fetchPendingReview).mockResolvedValue(null)
  vi.mocked(teachesCourse).mockResolvedValue(false)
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

  describe('filters', () => {
    const filter = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } })
    const titles = () => screen.queryAllByRole('listitem').map((row) => within(row).getByRole('button').textContent)

    async function openCourse() {
      vi.mocked(fetchMaterials).mockResolvedValue([
        material({ title: 'מבחן 2026', year: 2026 }),
        material({ title: 'מבחן 2025', year: 2025 }),
        material({ title: 'סיכום 2025', year: 2025, kind: 'summary' }),
      ])
      render(<CoursePage client={client} />)
      await choose('c1')
      await screen.findByLabelText('שנה')
    }

    it('offers each year of the course once, newest first', async () => {
      await openCourse()
      const options = within(screen.getByLabelText('שנה')).getAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual(['כל השנים', '2026', '2025'])
    })

    it('filters by type, by year, by both, and back to everything', async () => {
      await openCourse()
      expect(titles()).toEqual(['מבחן 2026', 'מבחן 2025', 'סיכום 2025'])
      filter('שנה', '2025')
      expect(titles()).toEqual(['מבחן 2025', 'סיכום 2025'])
      filter('סוג', 'exam')
      expect(titles()).toEqual(['מבחן 2025'])
      expect(screen.queryByRole('region', { name: 'סיכומים' })).not.toBeInTheDocument()
      filter('שנה', '')
      expect(titles()).toEqual(['מבחן 2026', 'מבחן 2025'])
      filter('סוג', '')
      expect(titles()).toHaveLength(3)
    })

    it('tells an empty year apart from an empty course', async () => {
      await openCourse()
      filter('שנה', '2026')
      expect(screen.getByText('אין סיכומים מהשנה הזאת.')).toBeInTheDocument()
      expect(screen.queryByText('עדיין אין סיכומים בקורס הזה.')).not.toBeInTheDocument()
    })

    it('starts over in another course', async () => {
      await openCourse()
      filter('שנה', '2026')
      await choose('c2')
      expect(await screen.findByLabelText('שנה')).toHaveValue('')
    })
  })

  it('shows new material after an upload, even if a filter was hiding it', async () => {
    vi.mocked(fetchMaterials).mockResolvedValue([material({ title: 'ישן', year: 2020 })])
    render(<CoursePage client={client} />)
    await choose('c1')
    fireEvent.change(await screen.findByLabelText('שנה'), { target: { value: '2020' } })
    fireEvent.click(screen.getByRole('button', { name: 'העלאת חומר' }))

    const form = screen.getByRole('button', { name: 'העלאה' }).closest('form')!
    const file = new File(['%PDF-1.4'], 'new.pdf', { type: 'application/pdf' })
    fireEvent.change(within(form).getByLabelText('קובץ PDF'), { target: { files: [file] } })
    vi.mocked(fetchMaterials).mockResolvedValue([material({ title: 'חדש', status: 'pending' })])
    fireEvent.submit(form)

    expect(await screen.findByRole('button', { name: 'חדש' })).toBeInTheDocument()
    expect(within(form).getByRole('status')).toHaveTextContent('ממתין לאישור')
  })

  it('reloads the open course after the lecturer approves a material', async () => {
    vi.mocked(fetchPendingReview).mockResolvedValue([
      { id: 'm1', kind: 'exam', title: 'חדש', year: 2026, file_path: 'user/a.pdf', courses: { name: 'אלגוריתמים' } },
    ])
    vi.mocked(reviewMaterial).mockResolvedValue(true)
    render(<CoursePage client={client} />)
    await choose('c1')
    await screen.findByText('עדיין אין מבחנים בקורס הזה.')

    vi.mocked(fetchMaterials).mockResolvedValue([material({ title: 'חדש' })])
    fireEvent.click(await screen.findByRole('button', { name: 'אישור: חדש' }))
    await waitFor(() => expect(screen.getByRole('region', { name: 'מבחנים' })).toHaveTextContent('חדש'))
    expect(screen.getByText('חדש: אושר ופורסם')).toBeInTheDocument()
  })

  describe('taking down approved material', () => {
    const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

    async function openAsLecturer() {
      vi.mocked(teachesCourse).mockResolvedValue(true)
      vi.mocked(fetchMaterials).mockResolvedValue([
        material({ id: 'm1', title: 'א' }),
        material({ id: 'm2', title: 'ב', status: 'pending' }),
      ])
      render(<CoursePage client={client} />)
      await choose('c1')
      await screen.findByRole('button', { name: 'הסרה: א' })
    }

    it('is not offered to students, or when the check fails', async () => {
      vi.mocked(fetchMaterials).mockResolvedValue([material({ title: 'א' })])
      vi.mocked(teachesCourse).mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('offline'))
      render(<CoursePage client={client} />)
      for (const course of ['c1', 'c2']) {
        await choose(course)
        await waitFor(() => expect(teachesCourse).toHaveBeenLastCalledWith(client, course))
        expect(await screen.findByRole('button', { name: 'א' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /הסרה/ })).not.toBeInTheDocument()
      }
    })

    it('is offered only on approved material, and asks first', async () => {
      await openAsLecturer()
      expect(screen.queryByRole('button', { name: 'הסרה: ב' })).not.toBeInTheDocument()
      press('הסרה: א')
      press('ביטול')
      expect(screen.getByRole('button', { name: 'הסרה: א' })).toBeInTheDocument()
      expect(removeMaterial).not.toHaveBeenCalled()
    })

    it('removes the right material and loads the list again', async () => {
      await openAsLecturer()
      press('הסרה: א')
      vi.mocked(removeMaterial).mockResolvedValue(true)
      vi.mocked(fetchMaterials).mockResolvedValue([material({ id: 'm1', title: 'א', status: 'rejected' })])
      press('כן, להסיר')
      expect(await screen.findByText('לא אושר')).toBeInTheDocument()
      expect(removeMaterial).toHaveBeenCalledExactlyOnceWith(client, 'm1')
      expect(screen.queryByRole('button', { name: 'הסרה: א' })).not.toBeInTheDocument()
    })

    it('says when it fails, and lets the lecturer try again', async () => {
      await openAsLecturer()
      press('הסרה: א')
      vi.mocked(removeMaterial).mockRejectedValueOnce(new Error('offline'))
      press('כן, להסיר')
      expect(await screen.findByRole('alert')).toHaveTextContent('ההסרה לא נשמרה')
      expect(screen.getByRole('button', { name: 'כן, להסיר' })).toBeEnabled()
    })
  })

  it('says when a course has no material', async () => {
    render(<CoursePage client={client} />)
    await choose('c1')
    expect(await screen.findByText('עדיין אין מבחנים בקורס הזה.')).toBeInTheDocument()
    expect(screen.getByText('עדיין אין סיכומים בקורס הזה.')).toBeInTheDocument()
    expect(screen.queryByLabelText('שנה')).not.toBeInTheDocument()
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
