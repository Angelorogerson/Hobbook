import { Link } from 'react-router-dom'
import { Eye } from 'lucide-react'
import { useAuthContext } from '@/store/AuthContext'
import './demo.css'

/** Says on every page that this is the demo, and leads to a real account. */
export default function DemoBar() {
  const { authState } = useAuthContext()
  if (!authState.user?.isDemo) return null
  return (
    <aside className="demo-bar" aria-label="Demo">
      <p>
        <Eye size={16} aria-hidden="true" />
        <span>
          <strong>Demo:</strong> Beispiele, keine echten Termine. Wird nach 24 Stunden gelöscht.
        </span>
      </p>
      <Link to="/registrieren">Eigenes Konto erstellen</Link>
    </aside>
  )
}
