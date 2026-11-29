import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const auth = { isLoggedIn: true }
vi.mock('@/store/AuthContext', () => ({
  useAuthContext: () => ({
    authState: { isLoading: false, isLoggedIn: auth.isLoggedIn, user: auth.isLoggedIn ? { _id: 'u1' } : null, token: 't' },
  }),
}))
const push = {
  supported: true,
  permission: 'default' as NotificationPermission,
  subscription: null as object | null,
  enablePush: vi.fn(),
}
vi.mock('@/utils/push', () => ({
  pushSupported: () => push.supported,
  pushPermission: () => push.permission,
  currentPushSubscription: async () => push.subscription,
  enablePush: () => push.enablePush(),
}))
const apis = { getMyEvents: vi.fn(), getPushKey: vi.fn() }
vi.mock('@/api/eventApi', () => ({ getMyEvents: () => apis.getMyEvents() }))
vi.mock('@/api/loopApi', () => ({ getPushKey: () => apis.getPushKey() }))
const toast = vi.fn()
vi.mock('@/components/ui/Toast', () => ({ useToast: () => toast }))

import PushOffer, { PUSH_OFFER_KEY, resetPushOfferCache } from './PushOffer'

const soon = { _id: 'e1', status: 'open', startAt: new Date(Date.now() + 86400000).toISOString() }
const past = { _id: 'e2', status: 'open', startAt: new Date(Date.now() - 86400000).toISOString() }
const QUESTION = 'Willst du sofort erfahren, wenn ein Spiel ausfällt?'

const openAt = (path = '/meine-events') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <PushOffer />
    </MemoryRouter>
  )

/** Let the async checks finish, then assert the card is absent. */
async function expectNoOffer() {
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.queryByText(QUESTION)).not.toBeInTheDocument()
}

beforeEach(() => {
  resetPushOfferCache()
  localStorage.clear()
  auth.isLoggedIn = true
  Object.assign(push, { supported: true, permission: 'default', subscription: null })
  push.enablePush.mockReset().mockResolvedValue(undefined)
  apis.getMyEvents.mockReset().mockResolvedValue({ created: [], joined: [soon], saved: [] })
  apis.getPushKey.mockReset().mockResolvedValue('key')
  toast.mockReset()
})

describe('PushOffer', () => {
  it('offers push to a signed-in person with a game coming up', async () => {
    openAt()
    expect(await screen.findByText(QUESTION)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Push aktivieren' })).toBeInTheDocument()
  })

  it('stays hidden for guests, unsupported browsers, denied permission and existing subscriptions', async () => {
    auth.isLoggedIn = false
    const a = openAt()
    await expectNoOffer()
    a.unmount()
    auth.isLoggedIn = true

    push.supported = false
    const b = openAt()
    await expectNoOffer()
    b.unmount()
    push.supported = true

    push.permission = 'denied'
    const c = openAt()
    await expectNoOffer()
    c.unmount()
    push.permission = 'default'

    push.subscription = { endpoint: 'x' }
    openAt()
    await expectNoOffer()
  })

  it('stays hidden without anything coming up or without push on the server', async () => {
    apis.getMyEvents.mockResolvedValue({ created: [past], joined: [{ ...soon, status: 'cancelled' }], saved: [soon] })
    const a = openAt()
    await expectNoOffer()
    a.unmount()

    resetPushOfferCache()
    apis.getMyEvents.mockResolvedValue({ created: [], joined: [soon], saved: [] })
    apis.getPushKey.mockResolvedValue(null)
    openAt()
    await expectNoOffer()
  })

  it('never shows on auth pages, the poster or the profile', async () => {
    for (const path of ['/login', '/registrieren', '/events/e1/aushang', '/profil', '/profil/benachrichtigungen']) {
      const r = openAt(path)
      await expectNoOffer()
      r.unmount()
    }
  })

  it('asks the server only once per session', async () => {
    const a = openAt()
    await screen.findByText(QUESTION)
    a.unmount()
    openAt('/benachrichtigungen')
    await screen.findByText(QUESTION)
    expect(apis.getMyEvents).toHaveBeenCalledTimes(1)
  })

  it('"Nicht jetzt" hides it and remembers that for 30 days', async () => {
    const user = userEvent.setup()
    const a = openAt()
    await user.click(await screen.findByRole('button', { name: 'Nicht jetzt' }))
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument()
    expect(Number(localStorage.getItem(PUSH_OFFER_KEY))).toBeGreaterThan(0)
    a.unmount()

    const b = openAt()
    await expectNoOffer()
    b.unmount()

    localStorage.setItem(PUSH_OFFER_KEY, String(Date.now() - 31 * 24 * 3600 * 1000))
    openAt()
    expect(await screen.findByText(QUESTION)).toBeInTheDocument()
  })

  it('turns push on and confirms with a toast', async () => {
    const user = userEvent.setup()
    openAt()
    await user.click(await screen.findByRole('button', { name: 'Push aktivieren' }))
    expect(push.enablePush).toHaveBeenCalled()
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Push ist an')))
    expect(screen.queryByText(QUESTION)).not.toBeInTheDocument()
  })

  it('explains the browser settings when the person refuses', async () => {
    push.enablePush.mockImplementation(async () => {
      push.permission = 'denied'
      throw new Error('blockiert')
    })
    const user = userEvent.setup()
    openAt()
    await user.click(await screen.findByRole('button', { name: 'Push aktivieren' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Website-Einstellungen/)
  })
})
