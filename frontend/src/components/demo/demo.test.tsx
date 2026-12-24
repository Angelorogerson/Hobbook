import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '@/store/AuthContext'
import { TOKEN_KEY } from '@/api/axiosInstance'
import EventCard from '@/components/events/EventCard'
import { makeEvent } from '@/test/fixtures'

const startDemo = vi.fn()
vi.mock('@/api/authApi', async (orig) => ({
  ...(await orig<typeof import('@/api/authApi')>()),
  startDemo: () => startDemo()(),
}))

import DemoBar from './DemoBar'
import DemoButton from './DemoButton'

const setup = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <DemoBar />
        <DemoButton />
      </AuthProvider>
    </MemoryRouter>
  )

describe('demo', () => {
  beforeEach(() => {
    localStorage.clear()
    startDemo.mockReset()
  })

  it('signs in with one tap and then says that this is the demo', async () => {
    startDemo.mockReturnValue(async () => ({ token: 'demo-token', user: { _id: 'd', name: 'Demo Gast', email: 'x', role: 'user', isDemo: true } }))
    setup()
    expect(screen.queryByRole('complementary', { name: 'Demo' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Demo ansehen' }))
    expect(await screen.findByRole('complementary', { name: 'Demo' })).toHaveTextContent('Beispiele')
    expect(screen.getByRole('link', { name: 'Eigenes Konto erstellen' })).toHaveAttribute('href', '/registrieren')
    expect(localStorage.getItem(TOKEN_KEY)).toBe('demo-token')
  })

  it('explains when the demo cannot start and lets the person try again', async () => {
    startDemo.mockReturnValue(async () => {
      throw new Error('offline')
    })
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Demo ansehen' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Demo ansehen' })).toBeEnabled()
  })

  it('labels examples in event cards, and only examples', () => {
    const card = (isDemo?: boolean) => (
      <MemoryRouter>
        <AuthProvider>
          <EventCard event={makeEvent({ isDemo })} />
        </AuthProvider>
      </MemoryRouter>
    )
    const { rerender } = render(card(true))
    expect(screen.getByText('Beispiel')).toBeInTheDocument()
    rerender(card())
    expect(screen.queryByText('Beispiel')).not.toBeInTheDocument()
  })
})
