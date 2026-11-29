import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { ErrorReportItem } from '@/api/errorApi'

const api = { listErrorReports: vi.fn(), updateErrorReport: vi.fn(), deleteErrorReport: vi.fn() }
vi.mock('@/api/errorApi', () => ({
  listErrorReports: (...a: unknown[]) => api.listErrorReports(...a),
  updateErrorReport: (...a: unknown[]) => api.updateErrorReport(...a),
  deleteErrorReport: (...a: unknown[]) => api.deleteErrorReport(...a),
}))

import AdminErrorsPage from './AdminErrorsPage'

const item = (over: Partial<ErrorReportItem> = {}): ErrorReportItem => ({
  _id: 'e1',
  source: 'client',
  message: 'TypeError: x is undefined',
  stack: 'TypeError\n    at Foo (Foo.tsx:1:1)',
  path: '/entdecken',
  userAgent: 'Mozilla/5.0',
  release: 'abc',
  count: 3,
  firstSeen: '2026-11-18T17:00:00.000Z',
  lastSeen: '2026-11-19T17:00:00.000Z',
  resolved: false,
  ...over,
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/admin/fehler']}>
      <AdminErrorsPage />
    </MemoryRouter>
  )

describe('AdminErrorsPage', () => {
  beforeEach(() => Object.values(api).forEach((f) => f.mockReset()))

  it('lists open errors with source, count and stack, and has its own tab', async () => {
    api.listErrorReports.mockResolvedValue([item(), item({ _id: 'e2', source: 'server', message: 'GET Boom', count: 1 })])
    renderPage()
    expect(await screen.findByText('TypeError: x is undefined')).toBeInTheDocument()
    expect(api.listErrorReports).toHaveBeenCalledWith('open')
    expect(screen.getByRole('link', { name: 'Fehler' })).toHaveAttribute('href', '/admin/fehler')
    const rows = screen.getAllByRole('listitem')
    expect(within(rows[0]).getByText('App')).toBeInTheDocument()
    expect(within(rows[0]).getByText('3-mal')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Details')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Server')).toBeInTheDocument()
  })

  it('marks as resolved, and deletes only after the confirmation', async () => {
    api.listErrorReports.mockResolvedValue([item(), item({ _id: 'e2', message: 'Zweiter' })])
    api.updateErrorReport.mockResolvedValue(item({ resolved: true }))
    api.deleteErrorReport.mockResolvedValue(undefined)
    const user = userEvent.setup()
    renderPage()

    const first = (await screen.findAllByRole('listitem'))[0]
    await user.click(within(first).getByRole('button', { name: 'Erledigt' }))
    expect(api.updateErrorReport).toHaveBeenCalledWith('e1', true)
    await waitFor(() => expect(screen.queryByText('TypeError: x is undefined')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Löschen' }))
    const dialog = await screen.findByRole('dialog', { name: 'Fehler löschen?' })
    expect(api.deleteErrorReport).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Endgültig löschen' }))
    expect(api.deleteErrorReport).toHaveBeenCalledWith('e2')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Keine offenen Fehler.' })).toBeInTheDocument())
  })

  it('shows an error with a retry when loading fails', async () => {
    api.listErrorReports.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([])
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Fehler konnten nicht geladen werden.')
    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
    expect(await screen.findByRole('heading', { name: 'Keine offenen Fehler.' })).toBeInTheDocument()
  })
})
