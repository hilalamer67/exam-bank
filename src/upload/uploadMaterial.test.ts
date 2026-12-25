// ai-assisted: T-03c, the order of the upload and what is sent. Supabase is replaced by a fake client.
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { uploadMaterial } from './uploadMaterial'

function setup() {
  const upload = vi.fn().mockResolvedValue({ error: null })
  const insert = vi.fn().mockResolvedValue({ error: null })
  const getSession = vi.fn().mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null })
  const bucket = vi.fn(() => ({ upload }))
  const table = vi.fn(() => ({ insert }))
  const client = { auth: { getSession }, storage: { from: bucket }, from: table } as unknown as SupabaseClient
  return { client, upload, insert, getSession, bucket, table }
}

const material = {
  courseId: 'c1',
  kind: 'exam' as const,
  title: 'מועד א',
  year: 2025,
  file: new File(['%PDF-1.4'], 'exam.pdf', { type: '' }),
}

describe('uploadMaterial', () => {
  it('stores the file in the user’s folder and then adds a row that points to it', async () => {
    const { client, upload, insert, bucket, table } = setup()
    await uploadMaterial(client, material)

    const path = upload.mock.calls[0][0]
    expect(path).toMatch(/^user-1\/[0-9a-f-]{36}\.pdf$/)
    expect(bucket).toHaveBeenCalledWith('materials')
    expect(table).toHaveBeenCalledWith('materials')
    // Exact match: sending a status would be rejected by the database.
    expect(insert).toHaveBeenCalledExactlyOnceWith({
      course_id: 'c1',
      uploaded_by: 'user-1',
      kind: 'exam',
      title: 'מועד א',
      year: 2025,
      file_path: path,
    })
    expect(upload.mock.invocationCallOrder[0]).toBeLessThan(insert.mock.invocationCallOrder[0])
  })

  it('sends the data as a PDF even when the browser does not know the type', async () => {
    const { client, upload } = setup()
    await uploadMaterial(client, material)
    const body = upload.mock.calls[0][1] as Blob
    expect(body.type).toBe('application/pdf')
    expect(body.size).toBe(material.file.size)
  })

  it('adds no row when the file was not stored', async () => {
    const { client, upload, insert } = setup()
    upload.mockResolvedValue({ error: new Error('storage') })
    await expect(uploadMaterial(client, material)).rejects.toThrow('storage')
    expect(insert).not.toHaveBeenCalled()
  })

  it('fails when the row was not added', async () => {
    const { client, insert } = setup()
    insert.mockResolvedValue({ error: new Error('row') })
    await expect(uploadMaterial(client, material)).rejects.toThrow('row')
  })

  it('sends nothing when nobody is signed in', async () => {
    const { client, getSession, upload } = setup()
    getSession.mockResolvedValue({ data: { session: null }, error: null })
    await expect(uploadMaterial(client, material)).rejects.toThrow('Not signed in')
    expect(upload).not.toHaveBeenCalled()
  })
})
