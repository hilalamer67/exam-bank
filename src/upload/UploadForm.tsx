// ai-assisted: T-03c, the upload form. It opens from a button, so the course page stays short.
import { useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Course } from '../courses/queries'
import { uploadMaterial, type NewMaterial } from './uploadMaterial'
import { validateFile } from './validateFile'

interface Props {
  client: SupabaseClient
  courses: Course[]
  // Shared with the course page, so the form and the list always show the same course.
  courseId: string
  onCourseChange: (courseId: string) => void
  onUploaded: () => void
}

export function UploadForm({ client, courses, courseId, onCourseChange, onUploaded }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const titleInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const file = fileInput.current?.files?.[0]
    setError('')
    setDone(false)
    if (!file) return setError('בחרו קובץ PDF.')

    setBusy(true)
    try {
      const check = await validateFile(file)
      if (!check.ok) return setError(check.message)
      await uploadMaterial(client, {
        courseId,
        kind: form.get('kind') as NewMaterial['kind'],
        title: String(form.get('title')).trim(),
        year: Number(form.get('year')),
        file,
      })
      // Type and year stay, for people who upload several files of one course.
      titleInput.current!.value = ''
      fileInput.current!.value = ''
      setDone(true)
      onUploaded()
    } catch {
      setError('ההעלאה נכשלה. בדקו את החיבור לאינטרנט ונסו שוב. מה שמילאתם נשאר בטופס.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) return <button type="button" className="open-upload" onClick={() => setOpen(true)}>העלאת חומר</button>

  return (
    <section className="card upload" aria-labelledby="upload-title">
      <h2 id="upload-title">העלאת חומר</h2>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label>
            קורס
            <select value={courseId} onChange={(event) => onCourseChange(event.target.value)} required>
              <option value="" disabled>בחרו קורס</option>
              {courses.map(({ id, name, code }) => <option key={id} value={id}>{name} ({code})</option>)}
            </select>
          </label>
          <label>
            סוג
            <select name="kind" defaultValue="" required>
              <option value="" disabled>בחרו סוג</option>
              <option value="exam">מבחן</option>
              <option value="summary">סיכום</option>
            </select>
          </label>
          <label>
            כותרת
            <input ref={titleInput} name="title" dir="auto" maxLength={200} pattern=".*\S.*" title="כתבו כותרת" required />
          </label>
          <label>
            שנה
            <input name="year" type="number" min={1990} max={2100} step={1} required />
          </label>
          <label>
            קובץ PDF
            <input ref={fileInput} type="file" accept=".pdf,application/pdf" aria-describedby="file-hint" required />
          </label>
          <p id="file-hint" className="hint">עד 20MB</p>
        </fieldset>
        {error && <p role="alert" className="error">{error}</p>}
        {done && <p role="status">החומר הועלה וממתין לאישור.</p>}
        <div className="actions">
          <button type="submit" disabled={busy}>{busy ? 'מעלה...' : 'העלאה'}</button>
          <button type="button" className="link" onClick={() => setOpen(false)} disabled={busy}>סגירה</button>
        </div>
      </form>
    </section>
  )
}
