import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RotateCw } from 'lucide-react'
import { reportError } from '@/utils/reportError'
import './ErrorBoundary.css'

interface Props {
  children: ReactNode
  /** When this changes (e.g. the path), a shown error is cleared. */
  resetKey?: string
}

interface State {
  error: Error | null
}

// Catches crashes in the page below it so the app never shows a blank screen.
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (!error.stack && info.componentStack) error.stack = info.componentStack
    reportError(error, { source: 'boundary' })
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="page error-fallback" role="alert">
        <span className="error-fallback-icon" aria-hidden="true">
          <AlertTriangle size={28} />
        </span>
        <h1 className="error-fallback-title">Hier ist etwas schiefgelaufen</h1>
        <p className="error-fallback-text">
          Diese Seite konnte nicht angezeigt werden. Wir haben den Fehler notiert. Lade die Seite neu oder geh zurück zur Startseite.
        </p>
        <div className="error-fallback-actions">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            <RotateCw size={16} aria-hidden="true" /> Neu laden
          </button>
          <a className="btn btn-secondary" href="/">
            <Home size={16} aria-hidden="true" /> Zur Startseite
          </a>
        </div>
        {import.meta.env.DEV && (
          <details className="error-fallback-details">
            <summary>Technische Details</summary>
            <pre>{error.message}</pre>
          </details>
        )}
      </div>
    )
  }
}
