// ai-assisted: S-06 and S-07, pick a course, see all of its material on one page and open the files.
import { useCallback, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { openInNewTab } from './openFile'
import { fetchCourses, fetchFileUrl, fetchMaterials, type Material } from './queries'
import { useLoad } from './useLoad'

const SECTIONS = [
  { kind: 'exam', title: 'מבחנים', empty: 'עדיין אין מבחנים בקורס הזה.' },
  { kind: 'summary', title: 'סיכומים', empty: 'עדיין אין סיכומים בקורס הזה.' },
] as const

const STATUS_LABEL = { approved: '', pending: 'ממתין לאישור', rejected: 'לא אושר' }

export function CoursePage({ client }: { client: SupabaseClient }) {
  const [courseId, setCourseId] = useState('')
  const { state, retry } = useLoad(useCallback(() => fetchCourses(client), [client]))

  if (state.status === 'loading') return <p role="status">טוען קורסים...</p>
  if (state.status === 'failed') return <LoadError text="לא הצלחנו לטעון את הקורסים." retry={retry} />
  if (state.data.length === 0) return <p>עדיין אין קורסים במאגר.</p>

  return (
    <>
      <label>
        קורס
        <select value={courseId} onChange={(event) => setCourseId(event.target.value)}>
          <option value="" disabled>בחרו קורס</option>
          {state.data.map(({ id, name, code }) => (
            <option key={id} value={id}>{name} ({code})</option>
          ))}
        </select>
      </label>
      {courseId && <CourseMaterials key={courseId} client={client} courseId={courseId} />}
    </>
  )
}

function CourseMaterials({ client, courseId }: { client: SupabaseClient; courseId: string }) {
  const { state, retry } = useLoad(useCallback(() => fetchMaterials(client, courseId), [client, courseId]))

  if (state.status === 'loading') return <p role="status">טוען חומרים...</p>
  if (state.status === 'failed') return <LoadError text="לא הצלחנו לטעון את החומרים." retry={retry} />

  return SECTIONS.map(({ kind, title, empty }) => {
    const items = state.data.filter((material) => material.kind === kind)
    return (
      <section key={kind} className="card" aria-labelledby={`${kind}-title`}>
        <h2 id={`${kind}-title`}>{title}</h2>
        {items.length === 0 ? <p>{empty}</p> : (
          <ul className="materials">
            {items.map((material) => <MaterialRow key={material.id} client={client} material={material} />)}
          </ul>
        )}
      </section>
    )
  })
}

function MaterialRow({ client, material }: { client: SupabaseClient; material: Material }) {
  const { title, year, status, file_path: path } = material
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)

  async function open() {
    setOpening(true)
    setFailed(false)
    try {
      await openInNewTab(() => fetchFileUrl(client, path))
    } catch {
      setFailed(true)
    } finally {
      setOpening(false)
    }
  }

  return (
    <li>
      <button type="button" className="link" onClick={open} disabled={opening}>
        <span dir="auto">{title}</span>
      </button>
      <span className="meta">
        {STATUS_LABEL[status] && <span className="badge">{STATUS_LABEL[status]}</span>} {year}
      </span>
      {failed && <p role="alert" className="error">לא הצלחנו לפתוח את הקובץ. נסו שוב.</p>}
    </li>
  )
}

function LoadError({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div role="alert">
      <p className="error">{text} בדקו את החיבור לאינטרנט.</p>
      <button type="button" onClick={retry}>לנסות שוב</button>
    </div>
  )
}
