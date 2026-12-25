// ai-assisted: S-06, loads data when a screen opens. Pass a stable `load` (useCallback).
import { useEffect, useState } from 'react'

export type LoadState<T> = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; data: T }

export function useLoad<T>(load: () => Promise<T>): { state: LoadState<T>; retry: () => void } {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // A late answer to an old request must not replace the current one.
    let current = true
    load().then(
      (data) => current && setState({ status: 'ready', data }),
      () => current && setState({ status: 'failed' }),
    )
    return () => {
      current = false
    }
  }, [load, attempt])

  function retry() {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }

  return { state, retry }
}
