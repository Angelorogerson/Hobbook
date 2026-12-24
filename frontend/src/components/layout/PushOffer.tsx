import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { BellRing, X } from 'lucide-react'
import { useAuthContext } from '@/store/AuthContext'
import { useToast } from '@/components/ui/Toast'
import { getMyEvents } from '@/api/eventApi'
import { getPushKey } from '@/api/loopApi'
import { currentPushSubscription, enablePush, pushPermission, pushSupported } from '@/utils/push'
import './PushOffer.css'

// A small card under the page that offers push once the person has a game coming up.

export const PUSH_OFFER_KEY = 'hobbook:push-offer-dismissed'
const REMEMBER_MS = 30 * 24 * 3600 * 1000

const BLOCKED_HELP =
  'Dein Browser blockiert Benachrichtigungen für Hobbook. Du kannst sie in den Website-Einstellungen erlauben (Schloss-Symbol neben der Adresse), danach unter Profil → Benachrichtigungen einschalten.'

/** Pages where the card would be in the way: sign-in flows, link pages, the poster, the map views and the profile itself. */
const HIDDEN = [
  /^\/login/,
  /^\/registrieren/,
  /^\/passwort-/,
  /^\/email-bestaetigen/,
  /^\/anmelden\//,
  /^\/antwort\//,
  /^\/stumm\//,
  /^\/willkommen/,
  /\/aushang$/,
  /^\/profil(\/|$)/,
  /^\/entdecken/,
  /^\/karte/,
]

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(PUSH_OFFER_KEY))
    return !!at && Date.now() - at < REMEMBER_MS
  } catch {
    return false
  }
}

function rememberDismissal() {
  try {
    localStorage.setItem(PUSH_OFFER_KEY, String(Date.now()))
  } catch {
    /* storage unavailable: the card just comes back next time */
  }
}

// One check per browser session and person (push configured on the server + something coming up).
let cached: { userId: string; result: Promise<boolean> } | null = null
export const resetPushOfferCache = () => {
  cached = null
}

async function hasReasonToOffer(): Promise<boolean> {
  const [key, mine] = await Promise.all([getPushKey(), getMyEvents()])
  if (!key) return false
  const now = Date.now()
  return [...mine.joined, ...mine.created].some((e) => e.status !== 'cancelled' && new Date(e.startAt).getTime() > now)
}

function offerFor(userId: string) {
  if (!cached || cached.userId !== userId) cached = { userId, result: hasReasonToOffer().catch(() => false) }
  return cached.result
}

export default function PushOffer() {
  const { pathname } = useLocation()
  const { authState } = useAuthContext()
  const toast = useToast()
  const userId = authState.isLoggedIn && !authState.user?.isDemo ? authState.user?._id : undefined
  const hiddenHere = HIDDEN.some((re) => re.test(pathname))

  const [eligible, setEligible] = useState(false)
  const [closed, setClosed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setEligible(false)
    if (!userId || !pushSupported() || pushPermission() === 'denied' || dismissedRecently()) return
    let live = true
    ;(async () => {
      const sub = await currentPushSubscription().catch(() => null)
      if (sub || !live) return
      const ok = await offerFor(userId)
      if (live) setEligible(ok)
    })()
    return () => {
      live = false
    }
  }, [userId])

  if (!userId || hiddenHere || !eligible || closed) return null

  const activate = async () => {
    setBusy(true)
    setError('')
    try {
      await enablePush()
      setClosed(true)
      resetPushOfferCache()
      toast('Push ist an. Fällt ein Spiel aus, erfährst du es sofort.')
    } catch (err) {
      setError(pushPermission() === 'denied' ? BLOCKED_HELP : err instanceof Error ? err.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  const later = () => {
    rememberDismissal()
    setClosed(true)
  }

  return (
    <div className="push-offer-wrap">
      <aside className="card push-offer" aria-labelledby="push-offer-title">
        <BellRing size={22} aria-hidden="true" className="push-offer-icon" />
        <div className="push-offer-body">
          <p id="push-offer-title" className="push-offer-title">
            Willst du sofort erfahren, wenn ein Spiel ausfällt?
          </p>
          <p className="hint">Push kommt auf diesem Gerät an, auch wenn Hobbook geschlossen ist. Du kannst es jederzeit im Profil ausschalten.</p>
          {error && (
            <p className="notice notice-danger" role="alert">
              {error}
            </p>
          )}
          <div className="push-offer-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={activate} disabled={busy}>
              {busy ? 'Einen Moment …' : 'Push aktivieren'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={later}>
              Nicht jetzt
            </button>
          </div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm push-offer-close" onClick={later} aria-label="Hinweis schließen">
          <X size={18} aria-hidden="true" />
        </button>
      </aside>
    </div>
  )
}
