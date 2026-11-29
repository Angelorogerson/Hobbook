import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { makeEvent } from '@/test/fixtures'

vi.mock('@/components/map/EventMap', () => ({ default: () => <div data-testid="fake-map" /> }))
vi.mock('@/api/commentApi', async (orig) => ({
  ...(await orig<typeof import('@/api/commentApi')>()),
  listComments: () => Promise.resolve([]),
}))

const api = { getEvent: vi.fn() }
vi.mock('@/api/eventApi', async (orig) => ({
  ...(await orig<typeof import('@/api/eventApi')>()),
  getEvent: (...a: unknown[]) => api.getEvent(...a),
}))
vi.mock('@/store/AuthContext', () => ({
  useAuthContext: () => ({ authState: { isLoggedIn: true, isLoading: false, user: { _id: 'u1', role: 'user', name: 'U' } } }),
}))

import EventDetailPage from './EventDetailPage'

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/events/e1']}>
      <Routes>
        <Route path="/events/:id" element={<EventDetailPage />} />
      </Routes>
    </MemoryRouter>
  )

const original = window.matchMedia
const setPhone = (matches: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: matches && q.includes('860px'), media: q, addEventListener() {}, removeEventListener() {} })) as never
}

describe('EventDetailPage host actions', () => {
  beforeEach(() => {
    api.getEvent.mockReset()
  })
  afterEach(() => {
    window.matchMedia = original
    document.title = ''
  })

  it('phones: "Verwalten" opens the menu and "Absagen" opens the cancel dialog', async () => {
    setPhone(true)
    api.getEvent.mockResolvedValue(makeEvent({ isOrganizer: true, isHost: true }))
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Verwalten' }))
    await user.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Absagen' }))
    expect(await screen.findByRole('dialog', { name: 'Event absagen?' })).toBeInTheDocument()
  })

  it('desktop: the actions are shown directly and "Absagen" opens the cancel dialog', async () => {
    setPhone(false)
    api.getEvent.mockResolvedValue(makeEvent({ isOrganizer: true, isHost: true }))
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByRole('link', { name: 'Bearbeiten' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Aushang drucken' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nochmal veranstalten' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Verwalten' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Absagen' }))
    expect(await screen.findByRole('dialog', { name: 'Event absagen?' })).toBeInTheDocument()
  })

  it.each([true, false])('non-hosts never see host actions (phone: %s)', async (phone) => {
    setPhone(phone)
    api.getEvent.mockResolvedValue(makeEvent({ isOrganizer: false, isHost: false }))
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Kick im Park' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Verwalten' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Verwalten' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Bearbeiten' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Absagen' })).not.toBeInTheDocument()
    // Everyone keeps the compact row.
    expect(screen.getByRole('button', { name: 'Teilen' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'In Kalender' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Melden' })).toBeInTheDocument()
  })

  it('sets the page title to the event title', async () => {
    api.getEvent.mockResolvedValue(makeEvent())
    renderPage()
    await screen.findByRole('heading', { name: 'Kick im Park' })
    expect(document.title).toBe('Kick im Park · Hobbook')
  })
})
