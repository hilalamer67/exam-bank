// ai-assisted: T-03b, client-side check of a file chosen for upload (PDF only, up to 20MB).
// This only gives a fast Hebrew error. The real limit is enforced by the storage bucket (T-03a).
export const MAX_FILE_BYTES = 20 * 1024 * 1024

export type FileErrorCode = 'empty' | 'tooLarge' | 'notPdf'

export type FileCheck = { ok: true } | { ok: false; code: FileErrorCode; message: string }

const MESSAGES: Record<FileErrorCode, string> = {
  empty: 'הקובץ ריק. בחרו קובץ אחר.',
  tooLarge: 'הקובץ גדול מדי. הגודל המרבי הוא 20MB.',
  notPdf: 'אפשר להעלות רק קובץ PDF.',
}

function fail(code: FileErrorCode): FileCheck {
  return { ok: false, code, message: MESSAGES[code] }
}

// A real PDF starts with "%PDF-". Checking it stops a renamed file (for example .exe -> .pdf).
async function startsWithPdfHeader(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer())
  return String.fromCharCode(...head) === '%PDF-'
}

export async function validateFile(file: File): Promise<FileCheck> {
  if (file.size === 0) return fail('empty')
  if (file.size > MAX_FILE_BYTES) return fail('tooLarge')
  // Some browsers leave the type empty, so an empty type is left to the header check below.
  const typeAllowed = file.type === '' || file.type === 'application/pdf'
  const looksLikePdf = typeAllowed && file.name.toLowerCase().endsWith('.pdf')
  if (!looksLikePdf) return fail('notPdf')
  if (!(await startsWithPdfHeader(file))) return fail('notPdf')
  return { ok: true }
}
