import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import EventCard from './EventCard'
import { makeEvent } from '@/test/fixtures'
import { eventPathForId, toQueryParams } from '@/api/eventApi'
import { plannedText, spotsText } from '@/utils/format'

const planned = () =>
  makeEvent({
    _id: 'plan-abc123',
    planned: true,
    title: 'Basketball am Uni-Platz',
    timezone: 'Europe/Berlin',
    // A Saturday at noon in Berlin
    opensAt: '2030-06-15T10:00:00.000Z',
    series: { _id: 'abc123', name: 'Basketball am Uni-Platz', weekday: 1, startTime: '20:00', memberCount: 3, isMember: false },
  })

describe('planned weekly game in discovery', () => {
  it('links to the Stammspiel, shows members and when answers open, and offers no bookmark', () => {
    render(
      <MemoryRouter>
        <EventCard event={planned()} />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Basketball am Uni-Platz' })).toHaveAttribute('href', '/stammspiel/abc123')
    expect(screen.getByText('3 Mitglieder · Zusagen ab Samstag')).toBeInTheDocument()
    expect(screen.getByText(/jeden Mo\./)).toBeInTheDocument()
    expect(screen.queryByText(/von \d+ dabei/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /merken/i })).not.toBeInTheDocument()
  })

  it('a real event keeps its event link and capacity', () => {
    render(
      <MemoryRouter>
        <EventCard event={makeEvent({ _id: 'e1', title: 'Kick', participantCount: 2, maxParticipants: 10 })} />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Kick' })).toHaveAttribute('href', '/events/e1')
    expect(screen.queryByText(/Zusagen ab/)).not.toBeInTheDocument()
  })

  it('helpers: paths, texts and the query flag', () => {
    expect(eventPathForId('plan-abc')).toBe('/stammspiel/abc')
    expect(eventPathForId('abc')).toBe('/events/abc')
    expect(plannedText({ series: { _id: 'g', name: 'x', memberCount: 1, isMember: false }, opensAt: '2030-06-15T10:00:00.000Z', timezone: 'Europe/Berlin' })).toBe(
      '1 Mitglied · Zusagen ab Samstag'
    )
    // Answers should already be open: don't name a day in the past
    expect(plannedText({ series: { _id: 'g', name: 'x', memberCount: 2, isMember: false }, opensAt: '2020-01-01T00:00:00.000Z', timezone: 'Europe/Berlin' })).toBe(
      '2 Mitglieder · Zusagen öffnen in Kürze'
    )
    expect(spotsText(planned())).toBe('3 Mitglieder · Zusagen ab Samstag')
    expect(toQueryParams({ planned: true }).planned).toBe('true')
    expect(toQueryParams({}).planned).toBeUndefined()
  })
})
