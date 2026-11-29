import type { RefObject } from 'react'
import { AlertTriangle, CalendarDays, CheckCircle2, CloudLightning, Share2, UserX, XCircle } from 'lucide-react'
import { decideEvent, disputeNoShow, type SportEvent } from '@/api/eventApi'
import { formatDateTime } from '@/utils/format'

interface Props {
  event: SportEvent
  /** Router state after the form: just published or just saved. */
  arrival: { created?: boolean; updated?: boolean }
  canManage: boolean
  busy: boolean
  run: (fn: () => Promise<SportEvent>, success: string) => void
  onShare: () => void
  liveRef: RefObject<HTMLDivElement>
}

/** Status lines under the title: live, saved, cancelled, over, changed, no-show, weather. */
export default function EventNotices({ event, arrival, canManage, busy, run, onShare, liveRef }: Props) {
  const isActive = event.status === 'open' || event.status === 'full'
  const changedSinceJoin = event.joined && !event.isOrganizer && event.changedAt
  return (
    <>
      {arrival.created && isActive && (
        <div className="notice notice-success event-live" role="status" ref={liveRef}>
          <CheckCircle2 size={20} aria-hidden="true" />
          <div className="notice-body">
            <p>
              <strong>Dein Event ist live.</strong> Teile den Link, damit Leute mitmachen.
            </p>
            <button type="button" className="btn btn-ink btn-sm event-live-share" onClick={onShare}>
              <Share2 size={14} aria-hidden="true" /> Event teilen
            </button>
          </div>
        </div>
      )}
      {arrival.updated && (
        <p className="notice notice-success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          Änderungen gespeichert.
        </p>
      )}
      {event.status === 'cancelled' && (
        <div className="notice notice-danger" role="status">
          <XCircle size={20} aria-hidden="true" />
          <div>
            <strong>Dieses Event wurde abgesagt.</strong>
            {event.cancelledReason && <p>Grund: {event.cancelledReason}</p>}
          </div>
        </div>
      )}
      {event.status === 'completed' && (
        <div className="notice" role="status">
          <CalendarDays size={18} aria-hidden="true" />
          Dieses Event ist bereits vorbei.
        </div>
      )}
      {changedSinceJoin && isActive && (
        <div className="notice notice-warning" role="status">
          <AlertTriangle size={20} aria-hidden="true" />
          <div>
            <strong>Termin oder Ort wurde geändert</strong> (am {formatDateTime(event.changedAt!)}). Bitte prüfe die Angaben unten.
          </div>
        </div>
      )}
      {event.myNoShow && (
        <div className="notice notice-warning" role="status">
          <UserX size={20} aria-hidden="true" />
          <div className="notice-body">
            {event.myNoShow.disputed ? (
              <p>Du hast widersprochen. Der Eintrag zählt nicht.</p>
            ) : (
              <>
                <p>
                  <strong>Du wurdest als nicht erschienen eingetragen.</strong> Stimmt das nicht? Du kannst innerhalb von 24 Stunden widersprechen.
                </p>
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => run(() => disputeNoShow(event._id), 'Widerspruch gespeichert.')}>
                  Widersprechen
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {canManage && isActive && event.weather?.severe && (
        <div className="notice notice-warning" role="status">
          <CloudLightning size={20} aria-hidden="true" />
          <div className="notice-body">
            <p>
              <strong>Wetterwarnung:</strong> {event.weather.summary}. Du entscheidest – Hobbook sagt nie von selbst ab.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => run(() => decideEvent(event._id, 'off', `Wetter: ${event.weather!.summary}`), 'Abgesagt. Alle wurden benachrichtigt.')}
            >
              Wegen Wetter absagen
            </button>
          </div>
        </div>
      )}
    </>
  )
}
