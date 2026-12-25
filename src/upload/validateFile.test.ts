// ai-assisted: T-03b unit tests for validateFile.
import { describe, expect, it } from 'vitest'
import { MAX_FILE_BYTES, validateFile } from './validateFile'

const pdfBytes = (extra = 10) => new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, ...new Array(extra).fill(0x20)])
const makeFile = (bytes: Uint8Array, name = 'exam.pdf', type = 'application/pdf') =>
  new File([bytes as BlobPart], name, { type })

describe('validateFile', () => {
  it('accepts a small PDF', async () => {
    expect(await validateFile(makeFile(pdfBytes()))).toEqual({ ok: true })
  })

  it('accepts a PDF of exactly 20MB', async () => {
    const bytes = new Uint8Array(MAX_FILE_BYTES)
    bytes.set(pdfBytes(0))
    expect(await validateFile(makeFile(bytes))).toEqual({ ok: true })
  })

  it('rejects a file one byte over 20MB', async () => {
    const bytes = new Uint8Array(MAX_FILE_BYTES + 1)
    bytes.set(pdfBytes(0))
    const result = await validateFile(makeFile(bytes))
    expect(result).toMatchObject({ ok: false, code: 'tooLarge' })
  })

  it('rejects an empty file', async () => {
    expect(await validateFile(makeFile(new Uint8Array()))).toMatchObject({ ok: false, code: 'empty' })
  })

  it('rejects a non-PDF type', async () => {
    const png = makeFile(pdfBytes(), 'photo.png', 'image/png')
    expect(await validateFile(png)).toMatchObject({ ok: false, code: 'notPdf' })
  })

  it('rejects a wrong extension even when the type says PDF', async () => {
    expect(await validateFile(makeFile(pdfBytes(), 'exam.docx'))).toMatchObject({ ok: false, code: 'notPdf' })
  })

  it('rejects a renamed file that is not really a PDF', async () => {
    const fake = makeFile(new TextEncoder().encode('MZ not a pdf'))
    expect(await validateFile(fake)).toMatchObject({ ok: false, code: 'notPdf' })
  })

  it('accepts an upper-case .PDF extension', async () => {
    expect(await validateFile(makeFile(pdfBytes(), 'EXAM.PDF'))).toEqual({ ok: true })
  })

  it('accepts a real PDF when the browser reports no type', async () => {
    expect(await validateFile(makeFile(pdfBytes(), 'exam.pdf', ''))).toEqual({ ok: true })
  })

  it('rejects a fake PDF when the browser reports no type', async () => {
    const fake = makeFile(new TextEncoder().encode('MZ not a pdf'), 'exam.pdf', '')
    expect(await validateFile(fake)).toMatchObject({ ok: false, code: 'notPdf' })
  })

  it('returns a Hebrew message', async () => {
    const result = await validateFile(makeFile(new Uint8Array()))
    expect(!result.ok && result.message).toMatch(/[א-ת]/)
  })
})
