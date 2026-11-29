import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import InstallHint, { INSTALL_DISMISSED_KEY, captureInstallPrompt } from './InstallHint'

let matches: Record<string, boolean> = {}
const originalMatchMedia = window.matchMedia

function setMedia(m: Record<string, boolean>) {
  matches = m
  window.matchMedia = ((q: string) => ({
    matches: !!matches[q],
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia
}

const PHONE = { '(pointer: coarse)': true }

function firePrompt() {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: string }>
  }
  event.prompt = vi.fn().mockResolvedValue(undefined)
  event.userChoice = Promise.resolve({ outcome: 'accepted' })
  act(() => {
    window.dispatchEvent(event)
  })
  return event
}

describe('InstallHint', () => {
  beforeAll(() => captureInstallPrompt())
  beforeEach(() => {
    localStorage.clear()
    setMedia(PHONE)
  })
  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('is hidden on a desktop computer', () => {
    setMedia({})
    const { container } = render(<InstallHint />)
    expect(container).toBeEmptyDOMElement()
  })

  it('is hidden when the app already runs installed', () => {
    setMedia({ ...PHONE, '(display-mode: standalone)': true })
    const { container } = render(<InstallHint />)
    expect(container).toBeEmptyDOMElement()
  })

  it('is hidden after it was dismissed, and "Nicht jetzt" remembers that', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<InstallHint />)
    expect(screen.getByText('Hobbook auf deinen Home-Bildschirm')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Nicht jetzt' }))
    expect(screen.queryByText('Hobbook auf deinen Home-Bildschirm')).not.toBeInTheDocument()
    expect(localStorage.getItem(INSTALL_DISMISSED_KEY)).toBe('1')
    unmount()

    const { container } = render(<InstallHint />)
    expect(container).toBeEmptyDOMElement()
  })

  it('explains the browser menu without an install offer, and shows "Installieren" after beforeinstallprompt', async () => {
    const user = userEvent.setup()
    render(<InstallHint />)
    expect(screen.queryByRole('button', { name: 'Installieren' })).not.toBeInTheDocument()
    expect(screen.getByText(/Menü deines Browsers/)).toBeInTheDocument()

    const event = firePrompt()
    expect(event.defaultPrevented).toBe(true)
    await user.click(await screen.findByRole('button', { name: 'Installieren' }))
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Hobbook auf deinen Home-Bildschirm')).not.toBeInTheDocument()
  })
})
