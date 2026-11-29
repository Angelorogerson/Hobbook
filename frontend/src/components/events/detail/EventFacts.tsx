import { CalendarDays, CloudLightning, ExternalLink, Gift, MapPin, Navigation, Signal, Users } from 'lucide-react'
import type { SportEvent } from '@/api/eventApi'
import { levelLabel } from '@/constants/sports'
import { formatEventDate, formatLongDate, osmLink, routeLink } from '@/utils/format'
import RollingNumber from '@/components/ui/RollingNumber'

/** The facts block: when, where, who, level, costs, weather. */
export default function EventFacts({ event }: { event: SportEvent }) {
  const { day, time } = formatEventDate(event.startAt, event.endAt, event.timezone)
  const hasCoords = event.location.lat !== null && event.location.lng !== null
  const isActive = event.status === 'open' || event.status === 'full'
  return (
    <dl className="event-facts">
      <div>
        <dt>
          <CalendarDays size={18} aria-hidden="true" /> Wann
        </dt>
        <dd>
          {formatLongDate(event.startAt, event.timezone)}
          <br />
          {time}
          <span className="sr-only"> ({day})</span>
        </dd>
      </div>
      <div>
        <dt>
          <MapPin size={18} aria-hidden="true" /> Wo
        </dt>
        <dd>
          <strong>{event.location.placeName}</strong>
          <br />
          {event.location.address}
          {event.location.city && !event.location.address.includes(event.location.city) ? `, ${event.location.city}` : ''}
          {hasCoords && (
            <span className="event-facts-links">
              <a href={routeLink(event.location.lat!, event.location.lng!)} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                <Navigation size={14} aria-hidden="true" /> Route
              </a>
              <a href={osmLink(event.location.lat!, event.location.lng!)} target="_blank" rel="noreferrer">
                In OpenStreetMap öffnen <ExternalLink size={12} aria-hidden="true" />
              </a>
            </span>
          )}
        </dd>
      </div>
      <div>
        <dt>
          <Users size={18} aria-hidden="true" /> Teilnehmende
        </dt>
        <dd>
          <RollingNumber value={event.participantCount} text={`${event.participantCount} von ${event.maxParticipants}`} />
          {isActive && ` · ${event.spotsLeft === 0 ? 'keine Plätze frei' : `${event.spotsLeft} ${event.spotsLeft === 1 ? 'Platz' : 'Plätze'} frei`}`}
        </dd>
      </div>
      <div>
        <dt>
          <Signal size={18} aria-hidden="true" /> Niveau
        </dt>
        <dd>{levelLabel(event.level)}</dd>
      </div>
      <div>
        <dt>
          <Gift size={18} aria-hidden="true" /> Kosten
        </dt>
        <dd>Kostenlos</dd>
      </div>
      {event.weather && (
        <div>
          <dt>
            <CloudLightning size={18} aria-hidden="true" /> Wetter
          </dt>
          <dd>{event.weather.summary}</dd>
        </div>
      )}
    </dl>
  )
}
