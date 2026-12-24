import { Link } from 'react-router-dom'
import { Repeat } from 'lucide-react'
import type { SportEvent } from '@/api/eventApi'
import { WEEKDAYS_SHORT } from '@/api/groupApi'
import StatusBadge from '@/components/events/StatusBadge'
import SportIcon from '@/components/ui/SportIcon'
import { DateTile } from '@/components/ui/DataPieces'
import { Avatar } from '@/components/ui/Avatar'
import { sportLabel } from '@/constants/sports'

/** Date tile, sport, status, title and who organizes. `launch` plays the "live" moment once. */
export default function EventHeader({ event, launch }: { event: SportEvent; launch: boolean }) {
  const { organizer } = event
  return (
    <header className={`event-detail-head${launch ? ' is-launch' : ''}`}>
      <DateTile iso={event.startAt} timeZone={event.timezone} size="lg" />
      <div>
        <div className="event-detail-tags">
          <span className="event-detail-sport">
            <SportIcon sport={event.sport} size={16} /> {sportLabel(event.sport)}
          </span>
          <StatusBadge status={event.status} />
          {event.series && (
            <Link to={`/stammspiel/${event.series._id}`} className="series-badge">
              <Repeat size={12} aria-hidden="true" /> Stammspiel
              {event.series.weekday ? ` · jeden ${WEEKDAYS_SHORT[event.series.weekday]}.` : ''}
            </Link>
          )}
          {event.isDemo && <span className="badge badge-neutral">Beispiel</span>}
          {event.visibility === 'unlisted' && <span className="badge badge-neutral">Nur per Link</span>}
        </div>
        <h1 className="page-title">{event.title}</h1>
        <p className="event-detail-organizer">
          <Avatar name={organizer.displayName} size="sm" />
          <span>
            Organisiert von{' '}
            {organizer._id ? (
              <Link to={`/leute/${organizer._id}`} className="person-link">
                <strong>{organizer.displayName}</strong>
              </Link>
            ) : (
              <strong>{organizer.displayName}</strong>
            )}
            {(organizer.memberSince || organizer.eventsHosted) && (
              <span className="event-detail-organizer-meta">
                {organizer.memberSince ? ` · dabei seit ${organizer.memberSince}` : ''}
                {organizer.eventsHosted ? ` · ${organizer.eventsHosted} ${organizer.eventsHosted === 1 ? 'Event' : 'Events'} organisiert` : ''}
              </span>
            )}
          </span>
        </p>
      </div>
    </header>
  )
}
