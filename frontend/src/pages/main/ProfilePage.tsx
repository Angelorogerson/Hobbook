import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuthContext } from '@/store/AuthContext'
import { apiError } from '@/api/axiosInstance'
import { SPORTS } from '@/constants/sports'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ProfileHead } from '@/components/account/ProfileTabs'
import ReliabilitySection from '@/components/account/ReliabilitySection'
import './ProfilePage.css'

/** /profil: personal details, reliability and links. */
export default function ProfilePage() {
  const { hash } = useLocation()
  // Emails link to /profil#benachrichtigungen; those settings have their own page now.
  if (hash === '#benachrichtigungen') return <Navigate to="/profil/benachrichtigungen" replace />
  return <ProfileDetails />
}

function ProfileDetails() {
  const { authState, updateUser } = useAuthContext()
  const user = authState.user!
  usePageTitle('Profil')

  const [name, setName] = useState(user.name)
  const [city, setCity] = useState(user.city || '')
  const [sports, setSports] = useState<string[]>(user.sports || [])
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'danger'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  return (
    <div className="page page--narrow profile">
      <ProfileHead title="Profil" />

      <section className="card profile-section">
        <h2>Persönliche Angaben</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setSaving(true)
            setProfileMsg(null)
            try {
              await updateUser({ name: name.trim(), city: city.trim(), sports })
              setProfileMsg({ type: 'success', text: 'Profil gespeichert.' })
            } catch (err) {
              setProfileMsg({ type: 'danger', text: apiError(err).message })
            } finally {
              setSaving(false)
            }
          }}
        >
          <div className="field">
            <label htmlFor="p-name">Name</label>
            <input id="p-name" className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required />
            <span className="hint">Öffentlich wird nur dein Vorname und der erste Buchstabe des Nachnamens gezeigt.</span>
          </div>
          <div className="field">
            <label htmlFor="p-city">Stadt</label>
            <input id="p-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} maxLength={100} />
          </div>
          <fieldset className="field">
            <legend className="label">Lieblingssportarten</legend>
            <div className="sport-chips">
              {SPORTS.map((s) => (
                <label key={s.key} className={`chip${sports.includes(s.key) ? ' is-on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={sports.includes(s.key)}
                    onChange={() => setSports((cur) => (cur.includes(s.key) ? cur.filter((x) => x !== s.key) : [...cur, s.key]))}
                  />
                  {s.label}
                </label>
              ))}
            </div>
          </fieldset>
          {profileMsg && (
            <p className={`notice notice-${profileMsg.type}`} role={profileMsg.type === 'danger' ? 'alert' : 'status'}>
              {profileMsg.text}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Wird gespeichert …' : 'Speichern'}
          </button>
        </form>
      </section>

      <ReliabilitySection userId={user._id} />

      <section className="card profile-section">
        <h2>Mehr</h2>
        <ul className="profile-links">
          {user.role === 'admin' && (
            <li>
              <Link to="/admin">Moderation</Link>
            </li>
          )}
          <li>
            <Link to="/ueber">So funktioniert Hobbook</Link>
          </li>
          <li>
            <Link to="/regeln">Community-Regeln</Link>
          </li>
          <li>
            <Link to="/feedback" state={{ from: '/profil' }}>
              Feedback geben
            </Link>
          </li>
          <li>
            <Link to="/datenschutz">Datenschutz</Link>
          </li>
          <li>
            <Link to="/impressum">Impressum</Link>
          </li>
        </ul>
      </section>
    </div>
  )
}
