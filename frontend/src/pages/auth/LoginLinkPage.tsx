// /anmelden/:token: sign in with the one-time link from an email (no password).
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { apiError } from '@/api/axiosInstance'
import { consumeLoginLink, isLinkToken } from '@/api/authApi'
import { useAuthContext } from '@/store/AuthContext'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import './auth.css'
import { usePageTitle } from '@/hooks/usePageTitle'

/** Only paths inside the app: never another site. */
export function safeNextPath(next: string | null): string {
  if (!next || next.length > 200) return '/'
  if (!next.startsWith('/') || next.startsWith('//') || /[\s\\]/.test(next)) return '/'
  return next
}

export default function LoginLinkPage() {
  usePageTitle('Anmelden')
  const { token } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { setSession } = useAuthContext()
  const [failed, setFailed] = useState(!isLinkToken(token))
  const [message, setMessage] = useState('')

  // The link works once, so it is sent exactly once per token (React StrictMode runs effects twice).
  const sentFor = useRef<string | null>(null)
  useEffect(() => {
    if (!isLinkToken(token)) {
      setFailed(true)
      return
    }
    if (sentFor.current === token) return
    sentFor.current = token
    const next = safeNextPath(params.get('weiter'))
    consumeLoginLink(token)
      .then((session) => {
        setSession(session.token, session.user)
        // Coming from a Stammspiel invitation: the page finishes joining by itself.
        const resume = next.startsWith('/s/') || next.startsWith('/stammspiel/') ? { resume: 'group' } : undefined
        navigate(next, { replace: true, state: resume })
      })
      .catch((err) => {
        const info = apiError(err, 'Die Anmeldung hat nicht geklappt. Bitte versuche es erneut.')
        setMessage(info.errors.token ? '' : info.message)
        setFailed(true)
      })
    // `params` and the helpers are stable for one link
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  return (
    <div className="auth-page">
      <div className="auth-card card">
        {failed ? (
          <>
            <h1>Dieser Link gilt nicht mehr</h1>
            <div className="notice notice-danger" role="alert">
              <AlertTriangle size={18} aria-hidden="true" />
              <p>{message || 'Anmelde-Links gelten 20 Minuten und funktionieren nur einmal. Fordere einfach einen neuen an.'}</p>
            </div>
            <Link to="/login" className="btn btn-primary btn-block">
              Zur Anmeldung
            </Link>
          </>
        ) : (
          <>
            <h1>Anmelden</h1>
            <LoadingSpinner label="Du wirst angemeldet …" />
          </>
        )}
      </div>
    </div>
  )
}
