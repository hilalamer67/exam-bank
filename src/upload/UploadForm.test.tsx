// ai-assisted: T-03c, what the user sees in the form. The upload itself is tested in uploadMaterial.test.ts.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UploadForm } from './UploadForm'
import { uploadMaterial } from './uploadMaterial'
import { MAX_FILE_BYTES } from './validateFile'

vi.mock('./uploadMaterial')

const client = {} as SupabaseClient
const pdf = () => new File(['%PDF-1.4 test'], 'exam.pdf', { type: 'application/pdf' })

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

function setup() {
  const onUploaded = vi.fn()
  const onCourseChange = vi.fn()
  render(
    <UploadForm
      client={client}
      courses={[{ id: 'c1', code: '101', name: 'אלגוריתמים' }, { id: 'c2', code: '102', name: 'מסדי נתונים' }]}
      courseId="c1"
      onCourseChange={onCourseChange}
      onUploaded={onUploaded}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'העלאת חומר' }))
  return { onUploaded, onCourseChange }
}

const change = (label: string, target: Record<string, unknown>) =>
  fireEvent.change(screen.getByLabelText(label), { target })

function fill(file: File) {
  change('סוג', { value: 'summary' })
  change('כותרת', { value: '  סיכום הרצאות ' })
  change('שנה', { value: '2025' })
  change('קובץ PDF', { files: [file] })
}

// jsdom does not see files that a test puts in a file input, so its own `required` check is skipped.
const submit = () => fireEvent.submit(screen.getByRole('button', { name: 'העלאה' }).closest('form')!)

describe('UploadForm', () => {
  it('uploads, says the material waits for approval, and refreshes the list', async () => {
    const { onUploaded } = setup()
    const file = pdf()
    fill(file)
    submit()
    expect(await screen.findByRole('status')).toHaveTextContent('החומר הועלה וממתין לאישור')
    expect(uploadMaterial).toHaveBeenCalledExactlyOnceWith(client, {
      courseId: 'c1',
      kind: 'summary',
      title: 'סיכום הרצאות',
      year: 2025,
      file,
    })
    expect(onUploaded).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('כותרת')).toHaveValue('')
  })

  it('explains an invalid file and does not send it', async () => {
    const { onUploaded } = setup()
    fill(new File(['not a pdf'], 'notes.pdf', { type: 'application/pdf' }))
    submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('אפשר להעלות רק קובץ PDF')
    expect(uploadMaterial).not.toHaveBeenCalled()
    expect(onUploaded).not.toHaveBeenCalled()
  })

  it('explains a file over 20MB and does not send it', async () => {
    setup()
    fill(new File([new Uint8Array(MAX_FILE_BYTES + 1)], 'big.pdf', { type: 'application/pdf' }))
    submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('הגודל המרבי הוא 20MB')
    expect(uploadMaterial).not.toHaveBeenCalled()
  })

  it('keeps what was filled in when the upload fails, and lets the user try again', async () => {
    const { onUploaded } = setup()
    vi.mocked(uploadMaterial).mockRejectedValueOnce(new Error('offline'))
    fill(pdf())
    submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('ההעלאה נכשלה')
    expect(onUploaded).not.toHaveBeenCalled()
    expect(screen.getByLabelText('סוג')).toHaveValue('summary')
    expect(screen.getByLabelText('כותרת')).toHaveValue('  סיכום הרצאות ')
    expect(screen.getByLabelText('שנה')).toHaveValue(2025)

    submit()
    expect(await screen.findByRole('status')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not upload twice while an upload is running', async () => {
    setup()
    let finish = () => {}
    vi.mocked(uploadMaterial).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    fill(pdf())
    submit()
    const button = await screen.findByRole('button', { name: 'מעלה...' })
    expect(button).toBeDisabled()
    await waitFor(() => expect(uploadMaterial).toHaveBeenCalledOnce())
    fireEvent.submit(button.closest('form')!)
    await act(async () => finish())
    expect(uploadMaterial).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'העלאה' })).toBeEnabled()
  })

  it('changes the course of the whole page', () => {
    const { onCourseChange } = setup()
    change('קורס', { value: 'c2' })
    expect(onCourseChange).toHaveBeenCalledWith('c2')
  })
})
