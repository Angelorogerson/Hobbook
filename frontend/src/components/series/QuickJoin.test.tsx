import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { Group } from '@/api/groupApi'
import { safeNextPath } from '@/pages/auth/LoginLinkPage'

const quickJoinGroup = vi.fn()
vi.mock('@/api/groupApi', async (orig) => ({
  ...(await orig<typeof import('@/api/groupApi')>()),
  quickJoinGroup: (...a: unknown[]) => quickJoinGroup(...a),
}))

const setSession = vi.fn()
vi.mock('@/store/AuthContext', () => ({
  useAuthContext: () => ({ setSession }),
}))

import QuickJoin from './QuickJoin'

const group = { _id: 'g1', name: 'Basketball am Uni-Platz' } as Group

function setup() {
  const onJoined = vi.fn()
  const onLogin = vi.fn()
  render(
    <MemoryRouter>
      <QuickJoin groupKey="g1" onJoined={onJoined} onLogin={onLogin} />
    </MemoryRouter>
  )
  return { onJoined, onLogin, user: userEvent.setup() }
}

describe('QuickJoin', () => {
  beforeEach(() => {
    quickJoinGroup.mockReset()
    setSession.mockReset()
  })

  it('asks only for name, email and the age confirmation, and never for a password', () => {
    setup()
    expect(screen.getByLabelText('Dein Name')).toBeInTheDocument()
    expect(screen.getByLabelText('E-Mail')).toBeInTheDocument()
    expect(screen.getByLabelText(/mindestens 16 Jahre/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Passwort/)).not.toBeInTheDocument()
  })

  it('shows what is missing and sends nothing', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Mitmachen' }))
    expect(screen.getByText(/gib deinen Namen an/)).toBeInTheDocument()
    expect(screen.getByText(/gültige E-Mail-Adresse/)).toBeInTheDocument()
    expect(screen.getByText(/mindestens 16 Jahre alt bist/)).toBeInTheDocument()
    expect(screen.getByLabelText('Dein Name')).toHaveAttribute('aria-invalid', 'true')
    expect(quickJoinGroup).not.toHaveBeenCalled()
  })

  it('a new person is signed in and joined in one step', async () => {
    const session = { status: 'joined', token: 't1', user: { _id: 'u1', name: 'Nora Neu', email: 'nora@hobbook.test', role: 'user' }, group }
    quickJoinGroup.mockResolvedValue(session)
    const { user, onJoined } = setup()
    await user.type(screen.getByLabelText('Dein Name'), ' Nora Neu ')
    await user.type(screen.getByLabelText('E-Mail'), 'nora@hobbook.test')
    await user.click(screen.getByLabelText(/mindestens 16 Jahre/))
    await user.click(screen.getByRole('button', { name: 'Mitmachen' }))

    expect(quickJoinGroup).toHaveBeenCalledWith('g1', { name: 'Nora Neu', email: 'nora@hobbook.test' })
    expect(setSession).toHaveBeenCalledWith('t1', session.user)
    expect(onJoined).toHaveBeenCalledWith(group)
  })

  it('a known address is told to check their inbox and is not signed in', async () => {
    quickJoinGroup.mockResolvedValue({ status: 'check_email', message: 'Wir haben dir einen Anmelde-Link geschickt.' })
    const { user, onJoined } = setup()
    await user.type(screen.getByLabelText('Dein Name'), 'Paul Spieler')
    await user.type(screen.getByLabelText('E-Mail'), 'paul@hobbook.test')
    await user.click(screen.getByLabelText(/mindestens 16 Jahre/))
    await user.click(screen.getByRole('button', { name: 'Mitmachen' }))

    expect(await screen.findByText('Schau in dein Postfach.')).toBeInTheDocument()
    expect(screen.getByText(/Anmelde-Link geschickt/)).toBeInTheDocument()
    expect(setSession).not.toHaveBeenCalled()
    expect(onJoined).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Mitmachen' })).not.toBeInTheDocument()
  })

  it('shows a server error and lets people with an account sign in instead', async () => {
    quickJoinGroup.mockRejectedValue(new Error('down'))
    const { user, onLogin } = setup()
    await user.type(screen.getByLabelText('Dein Name'), 'Nora Neu')
    await user.type(screen.getByLabelText('E-Mail'), 'nora@hobbook.test')
    await user.click(screen.getByLabelText(/mindestens 16 Jahre/))
    await user.click(screen.getByRole('button', { name: 'Mitmachen' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Schon ein Konto? Anmelden' }))
    expect(onLogin).toHaveBeenCalled()
  })
})

describe('sign-in link: where to continue', () => {
  it('only accepts paths inside the app', () => {
    expect(safeNextPath('/s/uniplatz')).toBe('/s/uniplatz')
    expect(safeNextPath('/meine-events')).toBe('/meine-events')
    for (const bad of [null, '', '//evil.example', 'https://evil.example', 'javascript:alert(1)', '/a b', '/a\\b', `/${'x'.repeat(300)}`]) {
      expect(safeNextPath(bad)).toBe('/')
    }
  })
})
