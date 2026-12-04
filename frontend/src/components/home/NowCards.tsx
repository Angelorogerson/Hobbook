import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bell, Check, Hourglass, Repeat } from 'lucide-react'
import { eventPath, type SportEvent } from '@/api/eventApi'
import AnswerCard from '@/components/series/AnswerCard'
import PendingSpot from '@/components/series/PendingSpot'
import EmailVerifyNotice from '@/components/account/EmailVerifyNotice'
import RollingNumber from '@/components/ui/RollingNumber'
import DrawnCheck from '@/components/ui/DrawnCheck'
import { Skeleton } from '@/components/ui/DataPieces'
import { formatShortWhen, relativeUntil } from '@/utils/format'
import { MOTION } from '@/utils/motion'

/** The drawn check celebrates "alles erledigt" once per browser session, not on every visit. */
function firstAllDone() {
  try {
    if (sessionStorage.getItem('hobbook_home_alldone')) return false
    sessionStorage.setItem('hobbook_home_alldone', '1')
  } catch {
    /* storage unavailable: static check */
    return false
  }
  return true
}

type Held = { event: SportEvent; leaving: boolean }

/**
 * "Jetzt dran": only things that need you, most urgent first, one main action
 * each. An answered game stays for a moment (the card shows the answer), then
 * leaves; it now sits in your week.
 */
export default function NowCards({
  loading,
  toAnswer,
  pending,
  unread,
  emailUnconfirmed,
  viewerId,
  now,
  onEvent,
}: {
  loading: boolean
  toAnswer: SportEvent[]
  pending: SportEvent[]
  unread: number
  emailUnconfirmed: boolean
  viewerId?: string
  now: Date
  onEvent: (e: SportEvent) => void
}) {
  const [held, setHeld] = useState<Record<string, Held>>({})
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  // Keep the order stable while an answered card lingers.
  const order = useRef<string[]>([])
  const ids = new Set(toAnswer.map((e) => e._id))
  const keep = order.current.filter((id) => ids.has(id) || held[id])
  const fresh = toAnswer.map((e) => e._id).filter((id) => !keep.includes(id))
  order.current = [...keep, ...fresh]
  const answerList = order.current
    .map((id) => toAnswer.find((e) => e._id === id) || held[id]?.event)
    .filter((e): e is SportEvent => !!e)

  const answered = (e: SportEvent) => {
    onEvent(e)
    if (held[e._id]) return
    setHeld((h) => ({ ...h, [e._id]: { event: e, leaving: false } }))
    timers.current.push(
      window.setTimeout(() => setHeld((h) => (h[e._id] ? { ...h, [e._id]: { ...h[e._id], leaving: true } } : h)), MOTION.dur8),
      window.setTimeout(
        () =>
          setHeld((h) => {
            const rest = { ...h }
            delete rest[e._id]
            return rest
          }),
        MOTION.dur8 + MOTION.dur4Out
      )
    )
  }

  const count = pending.length + answerList.length + (unread > 0 ? 1 : 0) + (emailUnconfirmed ? 1 : 0)
  // Decided the first time this mount reaches "alles erledigt"; never replays on refresh.
  const drawCheck = useRef<boolean | null>(null)
  if (!loading && count === 0 && drawCheck.current === null) drawCheck.current = firstAllDone()

  if (loading && count === 0) {
    return (
      <div className="now-card now-card--skeleton" aria-hidden="true">
        <Skeleton w="30%" h={12} />
        <Skeleton w="70%" h={20} />
        <Skeleton w="100%" h={44} r={12} />
      </div>
    )
  }

  if (count === 0) {
    return (
      <div className="now-done" role="status">
        {drawCheck.current ? <DrawnCheck size={40} /> : <Check size={28} aria-hidden="true" className="now-done-icon" />}
        <div>
          <p className="now-done-title">Alles erledigt.</p>
          <p className="hint">Keine offenen Antworten, keine neuen Nachrichten.</p>
        </div>
      </div>
    )
  }

  return (
    <ul className="now-list">
      {pending.map((e, i) => (
        <li key={`p-${e._id}`} className="now-card now-card--urgent m-enter" style={{ ['--i' as string]: i }}>
          <p className="now-kicker">
            <Hourglass size={14} aria-hidden="true" /> Nachgerückt
          </p>
          <Link to={eventPath(e)} className="now-title">
            {e.title}
          </Link>
          <PendingSpot event={e} onChange={onEvent} />
        </li>
      ))}
      {answerList.map((e, i) => {
        const h = held[e._id]
        return (
          <li
            key={`a-${e._id}`}
            className={`now-card m-enter${h?.leaving ? ' now-card--leaving' : ''}`}
            style={{ ['--i' as string]: pending.length + i }}
          >
            <p className="now-kicker">
              <Repeat size={14} aria-hidden="true" /> {h ? 'Gespeichert' : 'Bist du dabei?'}
            </p>
            <Link to={eventPath(e)} className="now-title">
              {e.series?.name || e.title}
            </Link>
            <p className="hint num">
              {formatShortWhen(e.startAt, e.timezone)}
              {e.deadlineAt && !h && (
                <>
                  {' · Antwort bis '}
                  {formatShortWhen(e.deadlineAt, e.timezone)} <span className="now-countdown">({relativeUntil(e.deadlineAt, now)})</span>
                </>
              )}
            </p>
            <AnswerCard compact event={e} viewerId={viewerId} onChange={answered} />
          </li>
        )
      })}
      {unread > 0 && (
        <li className="now-card m-enter" style={{ ['--i' as string]: pending.length + answerList.length }}>
          <Link to="/benachrichtigungen" className="now-row">
            <span className="now-row-icon" aria-hidden="true">
              <Bell size={18} />
            </span>
            <span className="now-row-text">
              <span className="now-title">Neue Nachrichten</span>
              <RollingNumber className="hint" value={unread} text={`${unread} ungelesen`} />
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </li>
      )}
      {emailUnconfirmed && (
        <li className="now-email">
          <EmailVerifyNotice />
        </li>
      )}
    </ul>
  )
}
