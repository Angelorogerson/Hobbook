import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

type TestUser = {
  _id: string
  name: string
  email: string
  role: 'user' | 'admin'
  city?: string
  sports?: string[]
  emailNotifications?: boolean
  hasPassword?: boolean
  notifyPrefs?: { questions: boolean; newEvents: boolean; digest: boolean }
}
const auth = {
  user: null as TestUser | null,
  updateUser: vi.fn(),
  logout: vi.fn(),
}
vi.mock('@/store/AuthContext', () => ({
  useAuthContext: () => ({
    authState: { isLoading: false, isLoggedIn: true, user: auth.user, token: 't' },
    updateUser: auth.updateUser,
    logout: auth.logout,
  }),
}))
vi.mock('@/utils/push', () => ({
  pushSupported: () => true,
  pushPermission: () => 'default',
  currentPushSubscription: async () => null,
  enablePush: vi.fn(),
  disablePush: vi.fn(),
}))
// The sections have their own tests; here only their place matters.
vi.mock('@/components/account/AlertsSection', () => ({ default: () => <h2>Such-Alarme</h2> }))
vi.mock('@/components/account/CalendarFeedSection', () => ({ default: () => <h2>Kalender-Abo</h2> }))
vi.mock('@/components/account/DataExportSection', () => ({ default: () => <h2>Deine Daten</h2> }))
vi.mock('@/components/account/EmailVerifyNotice', () => ({ default: () => null }))
vi.mock('@/components/account/ReliabilitySection', () => ({ default: () => <h2>Deine Verlässlichkeit</h2> }))
vi.mock('@/components/ui/Brand', () => ({ ThemeChoice: () => <p>Theme</p> }))

import ProfilePage from './ProfilePage'
import ProfileNotificationsPage from './ProfileNotificationsPage'
import AccountPage from './AccountPage'

function Where() {
  const { pathname, hash } = useLocation()
  return <output data-testid="where">{pathname + hash}</output>
}

function openAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/profil" element={<ProfilePage />} />
        <Route path="/profil/benachrichtigungen" element={<ProfileNotificationsPage />} />
        <Route path="/profil/konto" element={<AccountPage />} />
      </Routes>
      <Where />
    </MemoryRouter>
  )
}

const tabs = () => screen.getByRole('navigation', { name: 'Profilbereiche' })

beforeEach(() => {
  auth.user = { _id: 'u1', name: 'Paula Neu', email: 'paula@hobbook.test', role: 'user', city: 'Kaiserslautern', sports: ['basketball'] }
  auth.updateUser.mockReset().mockResolvedValue(undefined)
  auth.logout.mockReset()
})

describe('profile split into three pages', () => {
  it('/profil shows personal details and links, and marks its tab', () => {
    openAt('/profil')
    expect(screen.getByRole('heading', { level: 1, name: 'Profil' })).toBeInTheDocument()
    expect(screen.getByLabelText('Stadt')).toHaveValue('Kaiserslautern')
    expect(screen.getByRole('checkbox', { name: /Basketball/ })).toBeChecked()
    expect(screen.getByRole('heading', { name: 'Deine Verlässlichkeit' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Impressum' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Kalender-Abo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Konto löschen' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Profil' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Konto' })).not.toHaveAttribute('aria-current')
    expect(document.title).toMatch(/^Profil · /)
  })

  it('moves between the tabs', async () => {
    const user = userEvent.setup()
    openAt('/profil')
    await user.click(screen.getByRole('link', { name: 'Benachrichtigungen' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Benachrichtigungen' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Kalender-Abo' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Such-Alarme' })).toBeInTheDocument()
    expect(tabs().querySelector('[aria-current="page"]')).toHaveTextContent('Benachrichtigungen')

    await user.click(screen.getByRole('link', { name: 'Konto' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Konto' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Passwort ändern' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Deine Daten' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Konto löschen' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/profil/konto')
  })

  it('accounts without a password see "Passwort festlegen" on the Konto page', () => {
    auth.user = { ...auth.user!, hasPassword: false }
    openAt('/profil/konto')
    expect(screen.getByRole('heading', { name: 'Passwort festlegen' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Passwort ändern' })).not.toBeInTheDocument()
  })

  it('the old link /profil#benachrichtigungen opens the notification settings', async () => {
    openAt('/profil#benachrichtigungen')
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/profil/benachrichtigungen'))
    expect(screen.getByRole('heading', { level: 1, name: 'Benachrichtigungen' })).toBeInTheDocument()
  })
})

describe('notification categories', () => {
  it('shows "Meine Spiele" as always on and saves the other switches', async () => {
    auth.user = { ...auth.user!, notifyPrefs: { questions: true, newEvents: false, digest: true } }
    const user = userEvent.setup()
    openAt('/profil/benachrichtigungen')

    const games = screen.getByRole('checkbox', { name: 'Meine Spiele' })
    expect(games).toBeChecked()
    expect(games).toBeDisabled()
    expect(games).toHaveAccessibleDescription(/Immer an/)
    expect(screen.getByRole('checkbox', { name: 'Neue Events' })).not.toBeChecked()

    await user.click(screen.getByRole('checkbox', { name: 'Fragen & Nachrichten' }))
    expect(auth.updateUser).toHaveBeenCalledWith({ notifyPrefs: { questions: false } })
    await user.click(screen.getByRole('checkbox', { name: 'Tägliche Zusammenfassung' }))
    expect(auth.updateUser).toHaveBeenLastCalledWith({ notifyPrefs: { digest: false } })
    expect(await screen.findByText('Gespeichert.')).toHaveAttribute('role', 'status')
  })

  it('shows an error when saving fails', async () => {
    auth.updateUser.mockRejectedValue(Object.assign(new Error('x'), { isAxiosError: true, response: { status: 400, data: { message: 'Ungültige Einstellung' } } }))
    const user = userEvent.setup()
    openAt('/profil/benachrichtigungen')
    await user.click(screen.getByRole('checkbox', { name: 'Neue Events' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ungültige Einstellung')
  })
})
