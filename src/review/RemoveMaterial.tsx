// ai-assisted: S-14, lets a course lecturer take down material that was already approved.
// Nothing is deleted: the material becomes "rejected", so students stop seeing it.
import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { removeMaterial } from './reviewMaterials'

export function RemoveMaterial({ client, id, title, onRemoved }: {
  client: SupabaseClient
  id: string
  title: string
  onRemoved: () => void
}) {
  const [asking, setAsking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function remove() {
    setSaving(true)
    setFailed(false)
    try {
      await removeMaterial(client, id)
      onRemoved()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  if (!asking) {
    return (
      <div className="actions">
        <button type="button" className="link" onClick={() => setAsking(true)} aria-label={`הסרה: ${title}`}>
          הסרה
        </button>
      </div>
    )
  }

  return (
    <div className="actions confirm" role="group" aria-label={`הסרה: ${title}`}>
      <p>להסיר? סטודנטים אחרים לא יראו את החומר.</p>
      <button type="button" onClick={remove} disabled={saving}>כן, להסיר</button>
      <button type="button" className="secondary" onClick={() => setAsking(false)} disabled={saving}>ביטול</button>
      {failed && <p role="alert" className="error">ההסרה לא נשמרה. נסו שוב.</p>}
    </div>
  )
}
