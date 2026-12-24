import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, MapPin, ShieldCheck } from 'lucide-react'
import { getEvent, joinEvent, joinWaitlist, answerEvent, saveEvent, type SportEvent } from '@/api/eventApi'
import { apiError } from '@/api/axiosInstance'
import { useAuthContext } from '@/store/AuthContext'
import EventMap from '@/components/map/EventMap'
import CancelEventDialog from '@/components/events/CancelEventDialog'
import ReportDialog from '@/components/events/ReportDialog'
import EventComments from '@/components/events/EventComments'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { sportColor } from '@/constants/sports'
import { EmptyState } from '@/components/ui/DataPieces'
import { formatEventDate } from '@/utils/format'
import { Avatar } from '@/components/ui/Avatar'
import { useToast } from '@/components/ui/Toast'
import { Presence } from '@/hooks/usePresence'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useFlash } from '@/components/ui/SwapIcon'
import { celebrate } from '@/utils/celebrate'
import { MOTION, prefersReducedMotion } from '@/utils/motion'
import EventHeader from '@/components/events/detail/EventHeader'
import EventNotices from '@/components/events/detail/EventNotices'
import EventFacts from '@/components/events/detail/EventFacts'
import JoinActions from '@/components/events/detail/JoinActions'
import ManageMenu from '@/components/events/detail/ManageMenu'
import SecondaryActions from '@/components/events/detail/SecondaryActions'
import NoShowForm from '@/components/events/detail/NoShowForm'
import { useIsPhone } from '@/components/events/detail/useIsPhone'
import './EventDetailPage.css'

/**
 * Event page. One order, phone first (single column):
 *   title and status notices → action card (status + main action, host "Verwalten",
 *   Merken/Teilen/Kalender/Melden) → facts (+ map on phones) → description, Mitbringen →
 *   Fragen & Infos → host no-show marking (after the game) → who is in.
 * On desktop the action card and the map sit in a sticky side column next to it.
 */
export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { authState } = useAuthContext()

  const [event, setEvent] = useState<SportEvent | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<{ message: string; status?: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const joinRef = useRef<HTMLButtonElement>(null)
  const [copied, flash] = useFlash()
  const [actionError, setActionError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [dialog, setDialog] = useState<'cancel' | 'report' | null>(null)
  const [showAll, setShowAll] = useState(false)
  const toast = useToast()
  const phone = useIsPhone()
  usePageTitle(event?.title)

  useEffect(() => {
    if (!id) return
    let active = true
    setLoading(true)
    setLoadError(null)
    getEvent(id)
      .then((e) => active && setEvent(e))
      .catch((err) => active && setLoadError(apiError(err, 'Event konnte nicht geladen werden.')))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // Reload when auth changes so joined/organizer flags are correct.
  }, [id, authState.isLoggedIn])

  // Finish what a guest started before signing in (join or report), exactly once.
  const resume = (location.state as { resume?: string } | null)?.resume
  const resumed = useRef(false)
  useEffect(() => {
    if (!resume || resumed.current || !event || !authState.isLoggedIn) return
    resumed.current = true
    navigate(location.pathname, { replace: true, state: null })
    if (resume === 'report') {
      if (!event.isOrganizer) setDialog('report')
      return
    }
    if (resume === 'save') {
      if (!event.saved && !event.isOrganizer) {
        saveEvent(event._id)
          .then(() => {
            setEvent({ ...event, saved: true })
            toast('Gemerkt')
          })
          .catch(() => {})
      }
      return
    }
    if (event.joined || event.isOrganizer || event.waitlistPosition) return
    if (event.status !== 'open' && event.status !== 'full') return
    // A full single event: the visitor asked for the waiting list.
    const queue = event.status === 'full' && !event.series
    setBusy(true)
    ;(event.series ? answerEvent(event._id, 'in') : queue ? joinWaitlist(event._id) : joinEvent(event._id))
      .then((e) => {
        setEvent(e)
        setFeedback(e.joined ? 'Du bist dabei!' : e.waitlistPosition ? 'Du bist auf der Warteliste.' : '')
      })
      .catch((err) => setActionError(apiError(err).message))
      .finally(() => setBusy(false))
  }, [resume, event, authState.isLoggedIn, navigate, location.pathname, toast])

  const arrival = (location.state as { created?: boolean; updated?: boolean } | null) || {}
  // 6 · "Dein Event ist live": the launch plays once, right after publishing
  const [launch] = useState(() => !!arrival.created && !prefersReducedMotion())
  const liveRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!launch) return
    const t = window.setTimeout(() => celebrate(liveRef.current, { count: 10 }), MOTION.dur6)
    return () => window.clearTimeout(t)
  }, [launch])

  if (loading) return <LoadingSpinner fullScreen />

  if (loadError || !event) {
    const notFound = loadError?.status === 404
    return (
      <div className="page">
        <EmptyState
          icon={<AlertTriangle size={24} aria-hidden="true" />}
          title={notFound ? 'Event nicht gefunden' : 'Fehler'}
          action={
            <Link to="/entdecken" className="btn btn-primary">
              Andere Events entdecken
            </Link>
          }
        >
          {notFound ? 'Dieses Event existiert nicht oder wurde gelöscht.' : loadError?.message}
        </EmptyState>
      </div>
    )
  }

  const requireLogin = (intent: string) => {
    navigate('/login', { state: { from: location.pathname, intent } })
  }

  const run = async (fn: () => Promise<SportEvent>, success: string) => {
    setBusy(true)
    setActionError('')
    setFeedback('')
    try {
      // Only show the new state once the server confirmed it.
      const next = await fn()
      // 5 · Ball hit: the join is confirmed, balls fly out of the button
      if (next.joined && success === 'Du bist dabei!') celebrate(joinRef.current, { color: sportColor(next.sport), count: 10 })
      setEvent(next)
      setFeedback(success)
    } catch (err) {
      const info = apiError(err)
      setActionError(info.message)
      // Refresh to show the true state (e.g. it just became full).
      getEvent(event._id).then(setEvent).catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  const { day, time } = formatEventDate(event.startAt, event.endAt, event.timezone)
  const hasCoords = event.location.lat !== null && event.location.lng !== null
  const isActive = event.status === 'open' || event.status === 'full'
  const canManage = event.isHost ?? (event.isOrganizer || authState.user?.role === 'admin')
  const isSeries = !!event.series
  // The server takes no new questions once the event ended more than a week ago.
  const commentsClosed = Date.now() - new Date(event.endAt).getTime() > 7 * 24 * 3600 * 1000

  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({ title: event.title, text: `${event.title} – ${day}, ${time}`, url })
      } else {
        await navigator.clipboard.writeText(url)
        flash('share')
        toast('Link kopiert')
      }
    } catch {
      /* user dismissed share sheet */
    }
  }

  // One map only (WebGL): in the side column on desktop, after the facts on phones.
  const map = hasCoords ? (
    <EventMap events={[event]} selectedId={event._id} compact fitKey={event._id} label={`Karte: ${event.location.placeName}`} />
  ) : (
    <p className="notice">
      <MapPin size={18} aria-hidden="true" />
      Für dieses Event ist keine genaue Kartenposition hinterlegt.
    </p>
  )

  return (
    <div className="page event-detail" style={{ ['--sport-color' as string]: sportColor(event.sport) }}>
      <button type="button" className="btn btn-ghost btn-sm back-link" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/entdecken'))}>
        <ArrowLeft size={16} aria-hidden="true" /> Zurück
      </button>

      <div className="event-detail-grid">
        <div className="event-detail-top">
          <EventHeader event={event} launch={launch} />
          <EventNotices event={event} arrival={arrival} canManage={canManage} busy={busy} run={run} onShare={share} liveRef={liveRef} />
        </div>

        <aside className="event-detail-side">
          <div className="card event-action-card">
            <JoinActions
              event={event}
              onChange={setEvent}
              canManage={canManage}
              isLoggedIn={authState.isLoggedIn}
              viewerId={authState.user?._id}
              viewerIsDemo={authState.user?.isDemo}
              busy={busy}
              feedback={feedback}
              actionError={actionError}
              joinRef={joinRef}
              run={run}
              requireLogin={requireLogin}
            />
            <ManageMenu
              event={event}
              canManage={canManage}
              isActive={isActive}
              isSeries={isSeries}
              compact={phone}
              onCancel={() => setDialog('cancel')}
            />
            <SecondaryActions
              event={event}
              onSavedChange={(saved) => setEvent({ ...event, saved })}
              onShare={share}
              shared={copied === 'share'}
              onReport={() => (authState.isLoggedIn ? setDialog('report') : requireLogin('report'))}
            />
          </div>

          {!event.isOrganizer && (
            <p className="event-trust">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                Triff dich an öffentlichen Orten. <Link to="/regeln">Community-Regeln</Link>
              </span>
            </p>
          )}

          {!phone && map}
        </aside>

        <div className="event-detail-body">
          <EventFacts event={event} />
          {phone && <div className="event-detail-map">{map}</div>}

          {event.description && (
            <section className="event-description">
              <h2>Beschreibung</h2>
              <p className={event.description.length > 420 && !showAll ? 'is-clamped' : undefined}>{event.description}</p>
              {event.description.length > 420 && (
                <button type="button" className="btn btn-ghost btn-sm" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Weniger anzeigen' : 'Mehr anzeigen'}
                </button>
              )}
            </section>
          )}
          {event.bring && (
            <section className="event-description event-bring">
              <h2>Mitbringen</h2>
              <p>{event.bring}</p>
            </section>
          )}

          <EventComments eventId={event._id} isHost={canManage} closed={commentsClosed} />

          {event.canMarkNoShows && event.participants && <NoShowForm event={event} onSaved={setEvent} viewerId={authState.user?._id} />}

          {event.participants && !isSeries && (
            <section className="event-participants">
              <h2>Wer ist dabei</h2>
              <ul>
                {event.participants.map((p) => (
                  <li key={p._id || p.displayName}>
                    <Avatar name={p.displayName} size="sm" /> {p.displayName}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <Presence show={dialog === 'cancel'}>
        {dialog === 'cancel' && (
          <CancelEventDialog
            event={event}
            onClose={() => setDialog(null)}
            onCancelled={(e) => {
              setEvent(e)
              setDialog(null)
              setFeedback('Das Event wurde abgesagt.')
            }}
          />
        )}
      </Presence>
      <Presence show={dialog === 'report'}>
        {dialog === 'report' && <ReportDialog eventId={event._id} onClose={() => setDialog(null)} />}
      </Presence>
    </div>
  )
}
