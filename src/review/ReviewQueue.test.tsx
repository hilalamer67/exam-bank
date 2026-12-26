// ai-assisted: S-14, the review list. The queries are replaced; they are checked against
// a real database in tests/integration/review-material.test.ts.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openInNewTab } from '../courses/openFile'
import { fetchFileUrl } from '../courses/queries'
import { ReviewQueue } from './ReviewQueue'
import { fetchPendingReview, reviewMaterial, type PendingMaterial } from './reviewMaterials'

vi.mock('./reviewMaterials')
vi.mock('../courses/queries')
vi.mock('../courses/openFile')

const client = {} as SupabaseClient
const pending = (id: string, title: string): PendingMaterial => ({
  id,
  title,
  kind: 'exam',
  year: 2025,
  file_path: `user/${id}.pdf`,
  courses: { name: 'אלגוריתמים' },
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

async function open(materials: PendingMaterial[] | null) {
  vi.mocked(fetchPendingReview).mockResolvedValue(materials)
  const onReviewed = vi.fn()
  const view = render(<ReviewQueue client={client} onReviewed={onReviewed} />)
  if (materials) await screen.findByRole('region')
  return { onReviewed, view }
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('ReviewQueue', () => {
  it('shows nothing to a user who does not teach a course', async () => {
    const { view } = await open(null)
    await waitFor(() => expect(fetchPendingReview).toHaveBeenCalled())
    await Promise.resolve()
    expect(view.container).toBeEmptyDOMElement()
  })

  it('lists waiting material with its course, type and year', async () => {
    await open([pending('m1', 'מועד א')])
    expect(screen.getByRole('listitem')).toHaveTextContent(/מועד א.*מבחן · אלגוריתמים · 2025/)
  })

  it('says when nothing is waiting', async () => {
    await open([])
    expect(screen.getByText('אין חומרים שממתינים.')).toBeInTheDocument()
  })

  it.each([
    ['אישור', 'approved', 'אושר ופורסם'],
    ['דחייה', 'rejected', 'נדחה'],
  ])('saves the decision "%s" for the right material and removes it', async (button, decision, text) => {
    vi.mocked(reviewMaterial).mockResolvedValue(true)
    const { onReviewed } = await open([pending('m1', 'א'), pending('m2', 'ב')])
    press(`${button}: ב`)
    expect(await screen.findByRole('status')).toHaveTextContent(`ב: ${text}`)
    expect(reviewMaterial).toHaveBeenCalledExactlyOnceWith(client, 'm2', decision)
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'אישור: א' })).toBeEnabled()
    expect(onReviewed).toHaveBeenCalledOnce()
  })

  it('does not claim success when someone else decided first', async () => {
    vi.mocked(reviewMaterial).mockResolvedValue(false)
    await open([pending('m1', 'א')])
    press('אישור: א')
    expect(await screen.findByRole('status')).toHaveTextContent('כבר טופל')
    expect(screen.getByRole('status')).not.toHaveTextContent('פורסם')
  })

  it('keeps the material and allows another try when saving fails', async () => {
    vi.mocked(reviewMaterial).mockRejectedValue(new Error('offline'))
    const { onReviewed } = await open([pending('m1', 'א')])
    press('אישור: א')
    expect(await screen.findByRole('alert')).toHaveTextContent('ההחלטה לא נשמרה')
    expect(screen.getByRole('button', { name: 'אישור: א' })).toBeEnabled()
    expect(onReviewed).not.toHaveBeenCalled()
  })

  it('blocks a second click while saving', async () => {
    vi.mocked(reviewMaterial).mockReturnValue(new Promise(() => {}))
    await open([pending('m1', 'א')])
    press('אישור: א')
    expect(screen.getByRole('button', { name: 'אישור: א' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'דחייה: א' })).toBeDisabled()
  })

  it('opens the file so it can be read before deciding', async () => {
    vi.mocked(openInNewTab).mockImplementation(async (getUrl) => void (await getUrl()))
    await open([pending('m1', 'א')])
    press('א')
    await waitFor(() => expect(fetchFileUrl).toHaveBeenCalledWith(client, 'user/m1.pdf'))
  })

  it('recovers when loading the list fails', async () => {
    vi.mocked(fetchPendingReview).mockRejectedValueOnce(new Error('offline')).mockResolvedValue([])
    render(<ReviewQueue client={client} onReviewed={() => {}} />)
    await screen.findByRole('alert')
    press('לנסות שוב')
    expect(await screen.findByText('אין חומרים שממתינים.')).toBeInTheDocument()
  })
})
