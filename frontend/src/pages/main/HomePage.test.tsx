import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { makeEvent } from '@/test/fixtures'
import type { SportEvent } from '@/api/eventApi'

const { api, call, user } = vi.hoisted(() => {
  const api = {
    getMyEvents: vi.fn(),
    listEvents: vi.fn(),
    getMyGroups: vi.fn(),
    listGroups: vi.fn(),
    getUnreadCount: vi.fn(),
  }
  // A spy result may be a factory, so a test can reject without the spy tracking the rejection.
  const call =
    (f: (...a: unknown[]) => unknown) =>
    (...a: unknown[]) => {
      const r = f(...a)
      return typeof r === 'function' ? r() : r
    }
  const user = { current: { _id: 'u1', name: 'Max Muster', city: 'Berlin', sports: ['football'] as string[], emailVerified: true } }
  return { api, call, user }
})

vi.mock('@/components/events/EventCard', () => ({ default: ({ event }: { event: SportEvent }) => <h3>{event.title}</h3> }))
vi.mock('@/components/layout/InstallHint', () => ({ default: () => null }))

vi.mock('@/store/AuthContext', () => ({
  useAuthContext: () => ({ authState: { user: user.current, isAuthenticated: true }, refreshUser: vi.fn(), updateUser: vi.fn() }),
}))

vi.mock('@/api/eventApi', async (orig) => ({
  ...(await orig<typeof import('@/api/eventApi')>()),
  getMyEvents: call((...a) => api.getMyEvents(...a)),
  listEvents: call((...a) => api.listEvents(...a)),
}))
vi.mock('@/api/groupApi', async (orig) => ({
  ...(await orig<typeof import('@/api/groupApi')>()),
  getMyGroups: call((...a) => api.getMyGroups(...a)),
  listGroups: call((...a) => api.listGroups(...a)),
}))
vi.mock('@/api/loopApi', async (orig) => ({
  ...(await orig<typeof import('@/api/loopApi')>()),
  getUnreadCount: (...a: unknown[]) => api.getUnreadCount(...a),
}))

import HomePage from './HomePage'

const H = 3600 * 1000
const at = (h: number) => new Date(Date.now() + h * H).toISOString()
const series = { _id: 'g1', name: 'Mittwochskick', memberCount: 6, isMember: true }

const renderHome = () =>
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>
  )

describe('HomePage (Sport-Cockpit)', () => {
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset())
    sessionStorage.clear()
    localStorage.clear()
    user.current = { _id: 'u1', name: 'Max Muster', city: 'Berlin', sports: ['football'], emailVerified: true }
    api.getMyEvents.mockResolvedValue({ created: [], joined: [], saved: [] })
    api.getMyGroups.mockResolvedValue([])
    api.listGroups.mockResolvedValue([])
    api.listEvents.mockResolvedValue({ events: [makeEvent({ _id: 'n1', title: 'Basketball am Abend' })], total: 1, page: 1, limit: 12 })
    api.getUnreadCount.mockResolvedValue(0)
  })

  it('has one h1 and the three cockpit sections in order', async () => {
    renderHome()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Max$/)
    const h2 = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(h2.slice(0, 3)).toEqual(['Jetzt dran', 'Als Nächstes', 'In Berlin'])
    expect(await screen.findByRole('heading', { name: 'Basketball am Abend' })).toBeInTheDocument()
    expect(api.listEvents).toHaveBeenCalledWith(expect.objectContaining({ city: 'Berlin', limit: 12 }))
  })

  it('shows what needs you first: a moved-up spot before an open answer, plus unread messages', async () => {
    api.getUnreadCount.mockResolvedValue(3)
    api.getMyEvents.mockResolvedValue({
      created: [],
      joined: [makeEvent({ _id: 'p', title: 'Nachrück-Spiel', joined: true, myPendingPromotion: { confirmBy: at(1) }, startAt: at(4), endAt: at(6) })],
      saved: [],
    })
    api.getMyGroups.mockResolvedValue([
      {
        _id: 'g1',
        name: 'Mittwochskick',
        sport: 'football',
        location: { placeName: 'Park', address: '', city: 'Berlin', lat: 1, lng: 1 },
        memberCount: 6,
        upcoming: makeEvent({ _id: 'a', series, myAnswer: null, decision: 'open', deadlineAt: at(20), startAt: at(24), endAt: at(26), counts: { in: 2, out: 0, waiting: 0, noAnswer: 4 } }),
      },
    ])
    renderHome()
    const now = screen.getByRole('heading', { name: 'Jetzt dran' }).closest('section')!
    const items = await within(now).findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Nachgerückt')
    expect(items[0]).toHaveTextContent('Nachrück-Spiel')
    expect(within(now).getByRole('link', { name: 'Mittwochskick' })).toBeInTheDocument()
    expect(within(now).getByText(/Antwort bis/)).toBeInTheDocument()
    expect(await within(now).findByText('3 ungelesen')).toBeInTheDocument()
    expect(within(now).queryByText('Alles erledigt.')).not.toBeInTheDocument()
  })

  it('says "Alles erledigt" when nothing is open, and shows the next game big', async () => {
    api.getMyEvents.mockResolvedValue({
      created: [makeEvent({ _id: 'm', title: 'Mein Kick', isOrganizer: true, startAt: at(3), endAt: at(5) })],
      joined: [],
      saved: [],
    })
    renderHome()
    expect(await screen.findByText('Alles erledigt.')).toBeInTheDocument()
    const next = screen.getByRole('heading', { name: 'Als Nächstes' }).closest('section')!
    // Big card first, then the same game in the week strip
    expect((await within(next).findAllByRole('link', { name: 'Mein Kick' }))[0]).toHaveAttribute('href', '/events/m')
    expect(within(next).getByText(/^in [23] Std\./)).toBeInTheDocument()
    expect(within(next).getByText(/Du organisierst/)).toBeInTheDocument()
    expect(within(next).getByRole('tablist', { name: 'Deine nächsten sieben Tage' })).toBeInTheDocument()
  })

  it('stays usable when one request fails, and retries only that section', async () => {
    api.getMyEvents.mockReturnValueOnce(() => Promise.reject(new Error('offline')))
    renderHome()
    const next = screen.getByRole('heading', { name: 'Als Nächstes' }).closest('section')!
    expect(await within(next).findByText('Deine Termine konnten nicht geladen werden.')).toBeInTheDocument()
    // The rest of the page still works
    expect(await screen.findByRole('heading', { name: 'Basketball am Abend' })).toBeInTheDocument()
    const listCalls = api.listEvents.mock.calls.length
    await userEvent.setup().click(within(next).getByRole('button', { name: 'Erneut versuchen' }))
    expect(await within(next).findByText('Noch nichts geplant.')).toBeInTheDocument()
    expect(api.getMyEvents).toHaveBeenCalledTimes(2)
    expect(api.listEvents.mock.calls.length).toBe(listCalls)
  })

  it('filters "In deiner Nähe" by day and favourite sport', async () => {
    renderHome()
    await screen.findByRole('heading', { name: 'Basketball am Abend' })
    const u = userEvent.setup()
    await u.click(screen.getByRole('button', { name: 'Heute' }))
    expect(screen.getByRole('button', { name: 'Heute' })).toHaveAttribute('aria-pressed', 'true')
    expect(api.listEvents).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'Berlin', from: expect.any(String), to: expect.any(String) }))
    await u.click(screen.getByRole('button', { name: 'Fußball' }))
    expect(api.listEvents).toHaveBeenLastCalledWith(expect.objectContaining({ sport: 'football' }))
  })

  it('offers a quick setup on a first visit without city or sports', async () => {
    user.current = { _id: 'u1', name: 'Max Muster', city: '', sports: [], emailVerified: true }
    renderHome()
    expect(await screen.findByRole('heading', { name: 'Richte Hobbook in 20 Sekunden ein' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Jetzt einrichten' })).toHaveAttribute('href', '/willkommen')
    expect(screen.getByRole('heading', { level: 2, name: 'Demnächst auf Hobbook' })).toBeInTheDocument()
  })
})
