// ai-assisted: S-07, the state of a "open this file" button. Shared by the course page and the review list.
import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { openInNewTab } from './openFile'
import { fetchFileUrl } from './queries'

export function useOpenFile(client: SupabaseClient, path: string) {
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

  return { open, opening, failed }
}
