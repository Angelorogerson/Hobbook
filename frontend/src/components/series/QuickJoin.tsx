import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, MailCheck } from 'lucide-react'
import { apiError } from '@/api/axiosInstance'
import { quickJoinGroup, type Group } from '@/api/groupApi'
import { useAuthContext } from '@/store/AuthContext'

interface Props {
  /** Stammspiel id or invite code. */
  groupKey: string
  /** Called once the person is a member and signed in. */
  onJoined: (group: Group) => void
  /** People who already have an account sign in the usual way. */
  onLogin: () => void
}

/**
 * Join from an invite link with name and email only: no password, no extra steps.
 * A new address gets an account right away; a known address gets a sign-in link by email.
 */
export default function QuickJoin({ groupKey, onJoined, onLogin }: Props) {
  const id = useId()
  const { setSession } = useAuthContext()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [age, setAge] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mailSent, setMailSent] = useState('')

  if (mailSent) {
    return (
      <div className="notice notice-info quick-join-sent" role="status">
        <MailCheck size={18} aria-hidden="true" />
        <div className="notice-body">
          <p>
            <strong>Schau in dein Postfach.</strong> {mailSent}
          </p>
          <p className="hint">Der Link gilt 20 Minuten. Nichts angekommen? Schau auch im Spam-Ordner nach.</p>
        </div>
      </div>
    )
  }

  const validate = () => {
    const e: Record<string, string> = {}
    if (name.trim().length < 2) e.name = 'Bitte gib deinen Namen an (mind. 2 Zeichen).'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) e.email = 'Bitte gib eine gültige E-Mail-Adresse ein.'
    if (!age) e.ageConfirmed = 'Bitte bestätige, dass du mindestens 16 Jahre alt bist.'
    return e
  }

  const field = (key: 'name' | 'email') => ({
    'aria-invalid': !!errors[key],
    'aria-describedby': errors[key] ? `${id}-${key}-err` : undefined,
  })

  return (
    <form
      className="quick-join"
      noValidate
      onSubmit={async (ev) => {
        ev.preventDefault()
        setError('')
        const found = validate()
        setErrors(found)
        if (Object.keys(found).length) return
        setBusy(true)
        try {
          const res = await quickJoinGroup(groupKey, { name: name.trim(), email: email.trim() })
          if (res.status === 'joined') {
            setSession(res.token, res.user)
            onJoined(res.group)
          } else {
            setMailSent(res.message)
          }
        } catch (err) {
          const info = apiError(err, 'Das hat nicht geklappt. Bitte versuche es erneut.')
          setErrors(info.errors)
          setError(Object.keys(info.errors).length ? '' : info.message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <div className="quick-join-fields">
        <div className="field">
          <label htmlFor={`${id}-name`}>Dein Name</label>
          <input id={`${id}-name`} className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} {...field('name')} />
          {errors.name ? (
            <span id={`${id}-name-err`} className="error">
              {errors.name}
            </span>
          ) : (
            <span className="hint">Andere sehen nur „Vorname N.“</span>
          )}
        </div>
        <div className="field">
          <label htmlFor={`${id}-email`}>E-Mail</label>
          <input
            id={`${id}-email`}
            type="email"
            className="input"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            {...field('email')}
          />
          {errors.email ? (
            <span id={`${id}-email-err`} className="error">
              {errors.email}
            </span>
          ) : (
            <span className="hint">Dorthin kommt die wöchentliche Frage „Bist du dabei?“</span>
          )}
        </div>
      </div>
      <div className="field">
        <label className="check-row" htmlFor={`${id}-age`}>
          <input
            id={`${id}-age`}
            type="checkbox"
            checked={age}
            onChange={(e) => setAge(e.target.checked)}
            aria-invalid={!!errors.ageConfirmed}
            aria-describedby={errors.ageConfirmed ? `${id}-age-err` : undefined}
          />
          Ich bin mindestens 16 Jahre alt.
        </label>
        {errors.ageConfirmed && (
          <span id={`${id}-age-err`} className="error">
            {errors.ageConfirmed}
          </span>
        )}
      </div>
      {error && (
        <p className="notice notice-danger" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-lg quick-join-submit" disabled={busy}>
        {busy ? 'Einen Moment …' : 'Mitmachen'}
      </button>
      <p className="hint quick-join-foot">
        Kein Passwort nötig. Mit „Mitmachen“ legst du ein kostenloses Konto an und akzeptierst die{' '}
        <Link to="/datenschutz">Datenschutzhinweise</Link>.{' '}
        <button type="button" className="link-button" onClick={onLogin}>
          Schon ein Konto? Anmelden
        </button>
      </p>
    </form>
  )
}
