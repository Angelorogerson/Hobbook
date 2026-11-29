import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { makeEvent } from '@/test/fixtures'

vi.mock('@/components/map/LocationPicker', () => ({ default: () => <div data-testid="picker" /> }))
vi.mock('@/api/eventApi', async (orig) => ({
  ...(await orig<typeof import('@/api/eventApi')>()),
  getEvent: () => Promise.resolve(makeEvent({ _id: 'e1', isOrganizer: true })),
}))
vi.mock('@/api/placesApi', () => ({ getMyPlaces: () => Promise.resolve([]) }))
vi.mock('@/store/AuthContext', () => ({
  useAuthContext: () => ({ authState: { isLoggedIn: true, isLoading: false, user: { _id: 'u1', role: 'user', name: 'U' } } }),
}))

import EventFormPage from './EventFormPage'

const renderForm = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/events/neu" element={<EventFormPage />} />
        <Route path="/events/:id/bearbeiten" element={<EventFormPage />} />
      </Routes>
    </MemoryRouter>
  )

describe('EventFormPage title', () => {
  afterEach(() => {
    document.title = ''
  })

  it('names the tab after what the form does', async () => {
    renderForm('/events/neu')
    await screen.findByRole('heading', { name: 'Event erstellen' })
    expect(document.title).toBe('Event erstellen · Hobbook')
  })

  it('weekly create mode', async () => {
    renderForm('/events/neu?woche=1')
    await screen.findByRole('heading', { name: 'Stammspiel anlegen' })
    expect(document.title).toBe('Stammspiel anlegen · Hobbook')
  })

  it('edit mode', async () => {
    renderForm('/events/e1/bearbeiten')
    await screen.findByRole('heading', { name: 'Event bearbeiten' })
    expect(document.title).toBe('Event bearbeiten · Hobbook')
  })
})
