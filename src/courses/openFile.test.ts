// ai-assisted: S-07, the new tab must open before the link is ready.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openInNewTab } from './openFile'

afterEach(() => vi.restoreAllMocks())

function fakeTab() {
  const tab = { opener: window as unknown, location: { replace: vi.fn() }, close: vi.fn() }
  const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
  return { tab, open }
}

describe('openInNewTab', () => {
  it('opens the tab during the click, then sends it to the file', async () => {
    const { tab, open } = fakeTab()
    let answer: (url: string) => void = () => {}
    const done = openInNewTab(() => new Promise((resolve) => { answer = resolve }))
    expect(open).toHaveBeenCalledOnce()
    expect(tab.location.replace).not.toHaveBeenCalled()

    answer('https://files.test/a')
    await done
    expect(tab.location.replace).toHaveBeenCalledWith('https://files.test/a')
    expect(tab.opener).toBeNull()
  })

  it('closes the empty tab when there is no link', async () => {
    const { tab } = fakeTab()
    await expect(openInNewTab(() => Promise.reject(new Error('offline')))).rejects.toThrow('offline')
    expect(tab.close).toHaveBeenCalled()
  })
})
