import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Eye } from 'lucide-react'
import { startDemo } from '@/api/authApi'
import { apiError } from '@/api/axiosInstance'
import { useAuthContext } from '@/store/AuthContext'
import './demo.css'

interface Props {
  className?: string
  /** Where to go once signed in; without it the person stays on this page. */
  to?: string
  children?: ReactNode
}

/** One tap into a temporary demo account: no name, no email, nothing to fill in. */
export default function DemoButton({ className = 'btn btn-secondary', to, children = 'Demo ansehen' }: Props) {
  const { setSession } = useAuthContext()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const start = async () => {
    setBusy(true)
    setError('')
    try {
      const { token, user } = await startDemo()
      setSession(token, user)
      if (to) navigate(to, { replace: true })
    } catch (err) {
      setError(apiError(err, 'Die Demo konnte nicht gestartet werden.').message)
    }
    setBusy(false)
  }

  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={start}>
        <Eye size={18} aria-hidden="true" /> {busy ? 'Demo startet …' : children}
      </button>
      {error && (
        <p className="notice notice-danger demo-error" role="alert">
          <AlertTriangle size={18} aria-hidden="true" /> {error}
        </p>
      )}
    </>
  )
}
