import { Link } from 'react-router-dom'
import { ArrowRight, Compass, Plus, RefreshCw } from 'lucide-react'
import type { SportEvent } from '@/api/eventApi'
import type { HomePlace, NearbyWhen } from '@/pages/main/useHomeData'
import EventCard from '@/components/events/EventCard'
import AlertButton from '@/components/events/AlertButton'
import RollingNumber from '@/components/ui/RollingNumber'
import SportIcon from '@/components/ui/SportIcon'
import { EmptyState, EventCardSkeleton } from '@/components/ui/DataPieces'
import { sportColor, sportLabel } from '@/constants/sports'

const WHEN: { key: NearbyWhen; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'today', label: 'Heute' },
  { key: 'tomorrow', label: 'Morgen' },
  { key: 'weekend', label: 'Wochenende' },
]

export function discoverHref(place: HomePlace, when: NearbyWhen, sport: string) {
  const p = new URLSearchParams()
  if (place.kind === 'city') p.set('stadt', place.city)
  if (sport) p.set('sport', sport)
  if (when !== 'all') p.set('wann', when)
  const q = p.toString()
  return q ? `/entdecken?${q}` : '/entdecken'
}

/** "In deiner Nähe": quick time and sport filters, a rolling count, up to six cards. */
export default function NearbySection({
  place,
  sports,
  when,
  sport,
  onWhen,
  onSport,
  data,
  error,
  busy,
  reload,
}: {
  place: HomePlace
  sports: string[]
  when: NearbyWhen
  sport: string
  onWhen: (w: NearbyWhen) => void
  onSport: (s: string) => void
  data: { events: { event: SportEvent; distance?: number }[]; total: number } | null
  error: string
  busy: boolean
  reload: () => void
}) {
  const heading = place.kind === 'city' ? `In ${place.city}` : place.kind === 'near' ? 'In deiner Nähe' : 'Demnächst auf Hobbook'
  const filtered = when !== 'all' || !!sport
  return (
    <section className="home-section" aria-labelledby="home-near">
      <div className="home-section-head">
        <h2 id="home-near">{heading}</h2>
        <Link to={discoverHref(place, when, sport)} className="home-more">
          Mehr entdecken <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className="near-filters">
        <div className="near-chips" role="group" aria-label="Wann">
          {WHEN.map((w) => (
            <button key={w.key} type="button" className="chip" aria-pressed={when === w.key} onClick={() => onWhen(w.key)}>
              {w.label}
            </button>
          ))}
        </div>
        {sports.length > 0 && (
          <div className="near-chips" role="group" aria-label="Sportart">
            {sports.map((s) => (
              <button
                key={s}
                type="button"
                className="chip near-sport"
                aria-pressed={sport === s}
                style={{ ['--sport-color' as string]: sportColor(s) }}
                onClick={() => onSport(sport === s ? '' : s)}
              >
                <SportIcon sport={s} size={14} /> {sportLabel(s)}
              </button>
            ))}
          </div>
        )}
      </div>

      <p className="near-count hint" aria-live="polite">
        {data ? <RollingNumber value={data.total} text={`${data.total} ${data.total === 1 ? 'Event' : 'Events'} gefunden`} /> : ' '}
      </p>

      {error && (
        <div className="notice notice-danger" role="alert">
          <div className="notice-body">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
              <RefreshCw size={14} aria-hidden="true" /> Erneut versuchen
            </button>
          </div>
        </div>
      )}

      {!data && busy && (
        <div className="home-grid" aria-hidden="true">
          <EventCardSkeleton />
          <EventCardSkeleton />
        </div>
      )}

      {data && data.events.length === 0 && (
        <EmptyState
          as="h3"
          icon={<Compass size={24} aria-hidden="true" />}
          title={filtered ? 'Dafür ist gerade nichts geplant.' : place.kind === 'city' ? `In ${place.city} ist gerade nichts geplant.` : 'Gerade ist nichts geplant.'}
          action={
            <div className="state-actions">
              <Link to="/events/neu" className="btn btn-primary">
                <Plus size={18} aria-hidden="true" /> Event erstellen
              </Link>
              {place.kind === 'city' && <AlertButton city={place.city} sport={sport || undefined} variant="quiet" />}
            </div>
          }
        >
          Mach den Anfang – oder lass dir Bescheid sagen, sobald hier etwas startet.
        </EmptyState>
      )}

      {data && data.events.length > 0 && (
        <ul className={`home-grid${busy ? ' is-refreshing' : ''}`} aria-busy={busy}>
          {data.events.map(({ event, distance }, i) => (
            <li key={event._id} className="m-enter" style={{ ['--i' as string]: Math.min(i, 5) }}>
              <EventCard event={event} distanceKm={distance} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
