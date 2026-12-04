import { Link } from 'react-router-dom'
import { CalendarCheck, CalendarPlus, CloudSun, Compass, MapPin, Navigation, Repeat } from 'lucide-react'
import { eventPath, type SportEvent } from '@/api/eventApi'
import { DateTile, EmptyState, Skeleton } from '@/components/ui/DataPieces'
import { AvatarStack } from '@/components/ui/Avatar'
import SportIcon from '@/components/ui/SportIcon'
import { capacityText, downloadIcs, formatEventDate, routeLink } from '@/utils/format'
import { sportColor, sportLabel } from '@/constants/sports'

/** "in 2 Std. 15 Min.", "morgen", "in 3 Tagen", "läuft gerade" — precise when it is close. */
export function countdown(e: Pick<SportEvent, 'startAt' | 'endAt'>, now: Date) {
  const start = new Date(e.startAt).getTime()
  const ms = start - now.getTime()
  if (ms <= 0) return new Date(e.endAt).getTime() > now.getTime() ? 'läuft gerade' : 'vorbei'
  const min = Math.ceil(ms / 60000)
  if (min < 60) return `in ${min} Min.`
  if (min < 24 * 60) {
    const h = Math.floor(min / 60)
    const m = min % 60
    return m ? `in ${h} Std. ${m} Min.` : `in ${h} Std.`
  }
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((day(new Date(start)) - day(now)) / 86_400_000)
  return days === 1 ? 'morgen' : `in ${days} Tagen`
}

function myRole(e: SportEvent) {
  if (e.isOrganizer) return 'Du organisierst'
  if (e.waitlistPosition) return `Warteliste · Platz ${e.waitlistPosition}`
  if (e.series && e.myAnswer === 'waiting') return 'Warteliste'
  return 'Du bist dabei'
}

/** The one next game, big: when (live countdown), where (with route), who, weather, calendar. */
export default function NextUp({ event, loading, now }: { event: SportEvent | null; loading: boolean; now: Date }) {
  if (loading && !event) {
    return (
      <div className="next-card next-card--skeleton" aria-hidden="true">
        <Skeleton w={72} h={84} r={12} />
        <div className="next-body">
          <Skeleton w="35%" h={12} />
          <Skeleton w="75%" h={28} />
          <Skeleton w="55%" h={14} />
          <Skeleton w="45%" h={14} />
        </div>
      </div>
    )
  }
  if (!event) {
    return (
      <EmptyState
        as="h3"
        icon={<CalendarCheck size={24} aria-hidden="true" />}
        title="Noch nichts geplant."
        action={
          <div className="state-actions">
            <Link to="/entdecken" className="btn btn-primary">
              <Compass size={18} aria-hidden="true" /> Events entdecken
            </Link>
            <Link to="/events/neu?woche=1" className="btn btn-secondary">
              <Repeat size={16} aria-hidden="true" /> Stammspiel anlegen
            </Link>
          </div>
        }
      >
        Such dir unten etwas aus und tippe auf „Mitmachen“. Spielt ihr jede Woche? Mit einem Stammspiel fragt Hobbook jede Woche, wer dabei ist.
      </EmptyState>
    )
  }

  const e = event
  const people = (e.participants || []).map((p) => p.displayName)
  const taken = e.counts?.in ?? e.participantCount
  const soon = countdown(e, now)
  const live = soon === 'läuft gerade'
  return (
    <article className="next-card m-fade-in" style={{ ['--sport-color' as string]: sportColor(e.sport) }} aria-labelledby="next-title">
      <DateTile iso={e.startAt} timeZone={e.timezone} size="lg" />
      <div className="next-body">
        <p className="next-kicker">
          <span className="next-sport">
            <SportIcon sport={e.sport} size={14} /> {sportLabel(e.sport)}
          </span>
          <span className={`next-countdown num${live ? ' is-live' : ''}`} aria-live="off">
            {soon}
          </span>
        </p>
        <h3 id="next-title" className="next-title">
          <Link to={eventPath(e)}>{e.series?.name || e.title}</Link>
        </h3>
        <p className="next-meta num">
          {(() => {
            const d = formatEventDate(e.startAt, e.endAt, e.timezone)
            return `${d.day} · ${d.time}`
          })()}
        </p>
        <p className="next-meta">
          <MapPin size={14} aria-hidden="true" /> {e.location.placeName}
          {e.location.city ? `, ${e.location.city}` : ''}
        </p>
        {e.weather && (
          <p className={`next-meta${e.weather.severe ? ' next-weather--severe' : ''}`}>
            <CloudSun size={14} aria-hidden="true" /> {e.weather.summary}
            {typeof e.weather.tempC === 'number' ? ` · ${Math.round(e.weather.tempC)} °C` : ''}
          </p>
        )}
        <div className="next-people">
          {people.length > 0 && <AvatarStack names={people} total={taken} />}
          <span className="hint num">
            {capacityText(taken, e.maxParticipants)} · {myRole(e)}
          </span>
        </div>
        <div className="next-actions">
          {e.location.lat != null && e.location.lng != null && (
            <a className="btn btn-secondary btn-sm" href={routeLink(e.location.lat, e.location.lng)} target="_blank" rel="noopener noreferrer">
              <Navigation size={16} aria-hidden="true" /> Route
            </a>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadIcs(e)}>
            <CalendarPlus size={16} aria-hidden="true" /> Kalender
          </button>
        </div>
      </div>
    </article>
  )
}
