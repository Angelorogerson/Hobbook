import type { RefObject } from 'react'
import { AlertTriangle, Check, CheckCircle2, Hourglass, Info } from 'lucide-react'
import { decideEvent, joinEvent, joinWaitlist, leaveEvent, type SportEvent } from '@/api/eventApi'
import DemoButton from '@/components/demo/DemoButton'
import AnswerCard from '@/components/series/AnswerCard'
import PendingSpot from '@/components/series/PendingSpot'
import { CapacityMeter } from '@/components/ui/DataPieces'
import RollingNumber from '@/components/ui/RollingNumber'

interface Props {
  event: SportEvent
  onChange: (e: SportEvent) => void
  canManage: boolean
  isLoggedIn: boolean
  viewerId?: string
  viewerIsDemo?: boolean
  busy: boolean
  feedback: string
  actionError: string
  joinRef: RefObject<HTMLButtonElement>
  /** Runs an action against the server and shows `success` once it confirmed. */
  run: (fn: () => Promise<SportEvent>, success: string) => void
  requireLogin: (intent: string) => void
}

/**
 * Status and the main action at the top of the action card: the answer card of a weekly game,
 * or capacity plus join / waiting list / pending spot / leave for a single event.
 * On phones the join button sits in a fixed bar within thumb reach (`.join-bar`, page CSS).
 */
export default function JoinActions({ event, onChange, canManage, isLoggedIn, viewerId, viewerIsDemo, busy, feedback, actionError, joinRef, run, requireLogin }: Props) {
  const isSeries = !!event.series
  const isActive = event.status === 'open' || event.status === 'full'
  const onWaitlist = !!event.waitlistPosition
  // Examples can only be joined in the demo; real accounts stay out of them.
  const demoOnly = !!event.isDemo && !viewerIsDemo
  return (
    <>
      {isSeries ? (
        <AnswerCard event={event} onChange={onChange} viewerId={viewerId} onNeedLogin={() => requireLogin('join')} />
      ) : (
        <CapacityMeter taken={event.participantCount} max={event.maxParticipants} status={event.status} />
      )}
      {feedback && (
        <p key={feedback} className="notice notice-success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          {feedback}
        </p>
      )}
      {actionError && (
        <p key={actionError} className="notice notice-danger" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          {actionError}
        </p>
      )}

      {isSeries && canManage && isActive && event.decision === 'open' && (
        <button
          type="button"
          className="btn btn-secondary btn-block"
          disabled={busy}
          onClick={() => run(() => decideEvent(event._id, 'on'), 'Bestätigt. Alle, die dabei sind, wissen Bescheid.')}
        >
          <CheckCircle2 size={16} aria-hidden="true" /> Jetzt bestätigen
        </button>
      )}
      {!isSeries && isActive && event.myPendingPromotion && <PendingSpot event={event} onChange={onChange} />}
      {!isSeries && isActive && !event.isOrganizer && onWaitlist && (
        <>
          <p className="joined-note">
            <Hourglass size={18} aria-hidden="true" /> Du bist auf der Warteliste (Platz {event.waitlistPosition}).
          </p>
          <p className="hint">Wird ein Platz frei, rückst du automatisch nach und bekommst Bescheid.</p>
          <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={() => run(() => leaveEvent(event._id), 'Du bist nicht mehr auf der Warteliste.')}>
            Warteliste verlassen
          </button>
        </>
      )}
      {demoOnly && isActive && (
        <>
          <p className="notice notice-info">
            <Info size={18} aria-hidden="true" /> Das ist ein Beispiel, kein echter Termin.
          </p>
          {!isLoggedIn && <DemoButton className="btn btn-primary btn-block">In der Demo ausprobieren</DemoButton>}
        </>
      )}
      {!demoOnly && !isSeries && isActive && !event.isOrganizer && !event.joined && !onWaitlist && (
        <div className="join-bar">
          <p className="join-bar-info" aria-hidden="true">
            <strong>
              <RollingNumber value={event.spotsLeft} text={event.spotsLeft === 0 ? 'Voll' : `${event.spotsLeft} ${event.spotsLeft === 1 ? 'Platz' : 'Plätze'} frei`} />
            </strong>
            <span>Kostenlos</span>
          </p>
          <button
            ref={joinRef}
            type="button"
            className={`btn btn-block ${event.status === 'full' ? 'btn-secondary' : 'btn-primary'}`}
            disabled={busy}
            onClick={() =>
              !isLoggedIn
                ? requireLogin('join')
                : event.status === 'full'
                  ? run(() => joinWaitlist(event._id), 'Du bist auf der Warteliste.')
                  : run(() => joinEvent(event._id), 'Du bist dabei!')
            }
          >
            {busy
              ? 'Wird gespeichert …'
              : event.status === 'full'
                ? `Auf die Warteliste${event.waitlistCount ? ` (${event.waitlistCount} warten)` : ''}`
                : isLoggedIn
                  ? 'Mitmachen'
                  : 'Anmelden & mitmachen'}
          </button>
        </div>
      )}
      {!isSeries && isActive && event.joined && !event.isOrganizer && !event.myPendingPromotion && (
        <>
          <p className={`joined-note${feedback === 'Du bist dabei!' ? ' just-joined' : ''}`}>
            <Check size={18} aria-hidden="true" /> Du bist angemeldet.
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            disabled={busy}
            onClick={() => run(() => leaveEvent(event._id), 'Du bist ausgetreten. Dein Platz ist wieder frei.')}
          >
            {busy ? 'Wird gespeichert …' : 'Doch nicht dabei – austreten'}
          </button>
        </>
      )}
    </>
  )
}
