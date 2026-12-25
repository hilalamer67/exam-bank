// ai-assisted: S-07, opens a private file in a new tab.

// The tab must open during the click itself: after waiting for the link, browsers block it as a popup.
export async function openInNewTab(getUrl: () => Promise<string>): Promise<void> {
  const tab = window.open('', '_blank')
  try {
    const url = await getUrl()
    if (tab) {
      tab.opener = null
      tab.location.replace(url)
    } else {
      // Popups are blocked completely: open the file in this tab instead.
      window.location.assign(url)
    }
  } catch (error) {
    tab?.close()
    throw error
  }
}
