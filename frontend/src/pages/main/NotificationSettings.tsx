import { useEffect, useState } from 'react'
import { BellRing, Mail, Smartphone } from 'lucide-react'
import { useAuthContext, type NotifyPrefs } from '@/store/AuthContext'
import { apiError } from '@/api/axiosInstance'
import { currentPushSubscription, disablePush, enablePush, pushPermission, pushSupported } from '@/utils/push'

type PrefKey = keyof NotifyPrefs
type Busy = 'email' | 'push' | PrefKey | null

const DEFAULT_PREFS: NotifyPrefs = { questions: true, newEvents: true, digest: true }

const CATEGORIES: { key: PrefKey; label: string; hint: string }[] = [
  { key: 'questions', label: 'Fragen & Nachrichten', hint: 'Fragen und Antworten unter Events, die du organisierst oder zu denen du gefragt hast.' },
  { key: 'newEvents', label: 'Neue Events', hint: 'Treffer deiner Such-Alarme und neue Leute in deinem Stammspiel.' },
]

/** Profile → Benachrichtigungen: email on/off, push on this device, categories and the daily summary. */
export default function NotificationSettings() {
  const { authState, updateUser } = useAuthContext()
  const user = authState.user!
  const prefs = { ...DEFAULT_PREFS, ...user.notifyPrefs }
  const [emailOn, setEmailOn] = useState(user.emailNotifications !== false)
  const [pushOn, setPushOn] = useState(false)
  const [busy, setBusy] = useState<Busy>(null)
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string; at: 'channels' | 'categories' } | null>(null)
  const notice = (at: 'channels' | 'categories') =>
    msg?.at === at && (
      <p className={`notice notice-${msg.tone}`} role={msg.tone === 'danger' ? 'alert' : 'status'}>
        {msg.text}
      </p>
    )

  useEffect(() => {
    currentPushSubscription()
      .then((s) => setPushOn(!!s))
      .catch(() => {})
  }, [])

  const run = async (key: Busy, action: () => Promise<void>, success: string) => {
    const at = key === 'email' ? 'channels' : 'categories'
    setBusy(key)
    setMsg(null)
    try {
      await action()
      setMsg({ tone: 'success', text: success, at })
    } catch (err) {
      setMsg({ tone: 'danger', text: apiError(err).message, at })
    } finally {
      setBusy(null)
    }
  }

  const toggleEmail = (on: boolean) =>
    run(
      'email',
      async () => {
        await updateUser({ emailNotifications: on })
        setEmailOn(on)
      },
      on ? 'E-Mails sind an.' : 'E-Mails sind aus. In der App siehst du weiterhin alles.'
    )

  const togglePref = (key: PrefKey, on: boolean) =>
    run(key, () => updateUser({ notifyPrefs: { [key]: on } }), 'Gespeichert.')

  const togglePush = async (on: boolean) => {
    setBusy('push')
    setMsg(null)
    try {
      if (on) await enablePush()
      else await disablePush()
      setPushOn(on)
      setMsg({ tone: 'success', text: on ? 'Push ist auf diesem Gerät an.' : 'Push ist auf diesem Gerät aus.', at: 'channels' })
    } catch (err) {
      setMsg({ tone: 'danger', text: err instanceof Error ? err.message : 'Das hat nicht geklappt.', at: 'channels' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <section className="card profile-section" id="benachrichtigungen" aria-labelledby="ns-channels">
        <h2 id="ns-channels">Wie wir dich erreichen</h2>
        <p className="hint" style={{ marginBottom: 12 }}>
          <BellRing size={14} aria-hidden="true" /> In der App (Glocke) siehst du immer alles. Pro Termin schicken wir höchstens: Einladung, eine Erinnerung,
          ob's stattfindet, und kurz vorher die Erinnerung. Absagen und Änderungen kommen immer.
        </p>
        <label className="check-row">
          <input type="checkbox" checked={emailOn} disabled={busy === 'email'} onChange={(e) => toggleEmail(e.target.checked)} />
          <span>
            <Mail size={16} aria-hidden="true" /> E-Mails an {user.email}
          </span>
        </label>
        {pushSupported() && (
          <>
            <label className="check-row">
              <input type="checkbox" checked={pushOn} disabled={busy === 'push'} onChange={(e) => togglePush(e.target.checked)} />
              <span>
                <Smartphone size={16} aria-hidden="true" /> Push auf diesem Gerät
              </span>
            </label>
            {pushPermission() === 'denied' && (
              <p className="hint">
                Dein Browser blockiert Benachrichtigungen für Hobbook. Du kannst sie in den Website-Einstellungen (Schloss-Symbol neben der Adresse) erlauben.
              </p>
            )}
          </>
        )}
        {notice('channels')}
      </section>

      <section className="card profile-section" aria-labelledby="ns-categories">
        <h2 id="ns-categories">Worüber wir dich informieren</h2>
        <p className="hint" style={{ marginBottom: 12 }}>
          Gilt für E-Mail und Push. In der App (Glocke) siehst du trotzdem alles.
        </p>
        <div className="notify-pref">
          <label className="check-row">
            <input type="checkbox" checked disabled aria-describedby="np-games-hint" />
            <span>Meine Spiele</span>
          </label>
          <p className="hint" id="np-games-hint">
            Immer an: Einladungen, Zu- und Absagen, Änderungen, Nachrücken und Erinnerungen deiner Spiele. Damit du keine Absage verpasst.
          </p>
        </div>
        {CATEGORIES.map((c) => (
          <div className="notify-pref" key={c.key}>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs[c.key]}
                disabled={busy === c.key}
                aria-describedby={`np-${c.key}-hint`}
                onChange={(e) => togglePref(c.key, e.target.checked)}
              />
              <span>{c.label}</span>
            </label>
            <p className="hint" id={`np-${c.key}-hint`}>
              {c.hint}
            </p>
          </div>
        ))}
        <div className="notify-pref">
          <label className="check-row">
            <input
              type="checkbox"
              checked={prefs.digest}
              disabled={busy === 'digest' || !emailOn}
              aria-describedby="np-digest-hint"
              onChange={(e) => togglePref('digest', e.target.checked)}
            />
            <span>Tägliche Zusammenfassung</span>
          </label>
          <p className="hint" id="np-digest-hint">
            Fragen, neue Events und neue Mitglieder kommen höchstens einmal am Tag gesammelt per E-Mail. Push kommt trotzdem sofort.
          </p>
        </div>
        <p className="hint">Einzelne Stammspiele kannst du auf ihrer Seite stummschalten.</p>
        {notice('categories')}
      </section>
    </>
  )
}
