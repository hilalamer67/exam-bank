// ai-assisted: S-14, material that waits for this lecturer. Students see nothing here.
import { useCallback, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useLoad } from '../courses/useLoad'
import { useOpenFile } from '../courses/useOpenFile'
import { fetchPendingReview, reviewMaterial, type Decision, type PendingMaterial } from './reviewMaterials'

const KIND_LABEL = { exam: 'מבחן', summary: 'סיכום' }
const DONE_LABEL = { approved: 'אושר ופורסם', rejected: 'נדחה' }

export function ReviewQueue({ client, onReviewed }: { client: SupabaseClient; onReviewed: () => void }) {
  const { state, retry } = useLoad(useCallback(() => fetchPendingReview(client), [client]))
  const [handled, setHandled] = useState<string[]>([])
  const [message, setMessage] = useState('')

  if (state.status === 'loading') return null
  if (state.status === 'failed') {
    return (
      <div role="alert">
        <p className="error">לא הצלחנו לבדוק אם יש חומרים שממתינים לאישור שלך.</p>
        <button type="button" onClick={retry}>לנסות שוב</button>
      </div>
    )
  }
  if (state.data === null) return null

  const waiting = state.data.filter(({ id }) => !handled.includes(id))

  function finish(material: PendingMaterial, text: string) {
    setHandled((ids) => [...ids, material.id])
    setMessage(`${material.title}: ${text}`)
    onReviewed()
  }

  return (
    <section className="card review" aria-labelledby="review-title">
      <h2 id="review-title">ממתינים לאישור שלך ({waiting.length})</h2>
      {message && <p role="status">{message}</p>}
      {waiting.length === 0 ? <p>אין חומרים שממתינים.</p> : (
        <ul className="materials">
          {waiting.map((material) => (
            <ReviewRow
              key={material.id}
              client={client}
              material={material}
              onDone={(text) => finish(material, text)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function ReviewRow({ client, material, onDone }: {
  client: SupabaseClient
  material: PendingMaterial
  onDone: (text: string) => void
}) {
  const { id, title, kind, year, courses, file_path: path } = material
  const file = useOpenFile(client, path)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function decide(decision: Decision) {
    setSaving(true)
    setFailed(false)
    try {
      const saved = await reviewMaterial(client, id, decision)
      onDone(saved ? DONE_LABEL[decision] : 'כבר טופל על ידי מישהו אחר')
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <li>
      <button type="button" className="link" onClick={file.open} disabled={file.opening}>
        <span dir="auto">{title}</span>
      </button>
      <span className="meta">{KIND_LABEL[kind]} · {courses.name} · {year}</span>
      {file.failed && <p role="alert" className="error">לא הצלחנו לפתוח את הקובץ. נסו שוב.</p>}
      <div className="actions">
        <button type="button" onClick={() => decide('approved')} disabled={saving} aria-label={`אישור: ${title}`}>
          אישור
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => decide('rejected')}
          disabled={saving}
          aria-label={`דחייה: ${title}`}
        >
          דחייה
        </button>
      </div>
      {failed && <p role="alert" className="error">ההחלטה לא נשמרה. נסו שוב.</p>}
    </li>
  )
}
