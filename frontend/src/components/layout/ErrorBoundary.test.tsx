import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const reportError = vi.fn()
vi.mock('@/utils/reportError', () => ({ reportError: (...a: unknown[]) => reportError(...a) }))

import ErrorBoundary from './ErrorBoundary'

function Boom({ crash }: { crash: boolean }) {
  if (crash) throw new Error('Kaputt 42')
  return <p>Alles gut</p>
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    reportError.mockReset()
    // React logs caught render errors; keep the test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows a friendly fallback instead of a blank screen and reports once', () => {
    render(
      <ErrorBoundary resetKey="/a">
        <Boom crash />
      </ErrorBoundary>
    )
    expect(screen.getByRole('heading', { name: 'Hier ist etwas schiefgelaufen' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Neu laden/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Zur Startseite/ })).toHaveAttribute('href', '/')
    expect(reportError).toHaveBeenCalledTimes(1)
    expect(reportError.mock.calls[0][0]).toBeInstanceOf(Error)
    expect(reportError.mock.calls[0][1]).toEqual({ source: 'boundary' })
  })

  it('renders children when nothing goes wrong', () => {
    render(
      <ErrorBoundary resetKey="/a">
        <Boom crash={false} />
      </ErrorBoundary>
    )
    expect(screen.getByText('Alles gut')).toBeInTheDocument()
    expect(reportError).not.toHaveBeenCalled()
  })

  it('recovers when resetKey changes (navigating away)', () => {
    const { rerender } = render(
      <ErrorBoundary resetKey="/a">
        <Boom crash />
      </ErrorBoundary>
    )
    expect(screen.getByText('Hier ist etwas schiefgelaufen')).toBeInTheDocument()

    // Same key: the fallback stays even if the child would now render.
    rerender(
      <ErrorBoundary resetKey="/a">
        <Boom crash={false} />
      </ErrorBoundary>
    )
    expect(screen.getByText('Hier ist etwas schiefgelaufen')).toBeInTheDocument()

    rerender(
      <ErrorBoundary resetKey="/b">
        <Boom crash={false} />
      </ErrorBoundary>
    )
    expect(screen.getByText('Alles gut')).toBeInTheDocument()
    expect(screen.queryByText('Hier ist etwas schiefgelaufen')).not.toBeInTheDocument()
    expect(reportError).toHaveBeenCalledTimes(1)
  })
})
