import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, MapPin, RefreshCw, Repeat, Search, Sparkles } from 'lucide-react'
import { rhythmText } from '@/api/groupApi'
import { useAuthContext } from '@/store/AuthContext'
import { usePageTitle } from '@/hooks/usePageTitle'
import InstallHint from '@/components/layout/InstallHint'
import { useUnreadCount } from '@/components/layout/NotificationBell'
import NowCards from '@/components/home/NowCards'
import NextUp from '@/components/home/NextUp'
import WeekStrip from '@/components/home/WeekStrip'
import NearbySection from '@/components/home/NearbySection'
import EventCard from '@/components/events/EventCard'
import SportIcon from '@/components/ui/SportIcon'
import { sportLabel } from '@/constants/sports'
import { placeFor, useHomeData, type NearbyWhen } from './useHomeData'
import './HomePage.css'

export function greeting(now: Date) {
  const h = now.getHours()
  if (h >= 5 && h < 11) return 'Guten Morgen'
  if (h >= 11 && h < 17) return 'Hallo'
  if (h >= 17 && h < 23) return 'Guten Abend'
  return 'Noch wach'
}

function SectionError({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div className="notice notice-danger" role="alert">
      <div className="notice-body">
        <p>{text}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
          <RefreshCw size={14} aria-hidden="true" /> Erneut versuchen
        </button>
      </div>
    </div>
  )
}

/**
 * Signed-in start page, a sports cockpit: first what needs you now, then
 * what is next for you, then what is on nearby. Each section loads, fails and
 * retries on its own.
 */
export default function HomePage() {
  usePageTitle('Start')
  const navigate = useNavigate()
  const { authState } = useAuthContext()
  const user = authState.user
  const firstName = user?.name?.split(' ')[0] || ''
  const favourites = useMemo(() => user?.sports || [], [user?.sports])
  const place = useMemo(() => placeFor(user?.city), [user?.city])

  const [when, setWhen] = useState<NearbyWhen>('all')
  const [sport, setSport] = useState('')
  const [query, setQuery] = useState('')
  const home = useHomeData({ place, favourites, when, sport })
  const unread = useUnreadCount(true)

  const scheduleLoading = !home.mine.loaded || !home.groups.loaded
  const emailUnconfirmed = user?.emailVerified === false
  const firstVisit =
    !scheduleLoading && place.kind === 'none' && favourites.length === 0 && home.agenda.length === 0 && home.toAnswer.length === 0 && home.planned.length === 0

  const today = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }).format(home.now)
  const placeText = place.kind === 'city' ? place.city : place.kind === 'near' ? 'in deiner Nähe' : 'überall'

  const search = (ev: FormEvent) => {
    ev.preventDefault()
    const p = new URLSearchParams()
    const q = query.trim()
    if (q) p.set('suche', q.slice(0, 60))
    if (place.kind === 'city') p.set('stadt', place.city)
    const s = p.toString()
    navigate(s ? `/entdecken?${s}` : '/entdecken')
  }

  return (
    <div className="page home">
      <header className="home-head">
        <div>
          <h1 className="page-title">{firstName ? `${greeting(home.now)}, ${firstName}` : greeting(home.now)}</h1>
          <p className="home-context">
            <span>{today}</span>
            <span aria-hidden="true">·</span>
            <span className="home-place">
              <MapPin size={14} aria-hidden="true" /> {placeText}
            </span>
            <Link to="/profil" className="home-place-edit" aria-label={`Ort ändern (aktuell: ${placeText})`}>
              ändern
            </Link>
          </p>
        </div>
        <form role="search" className="home-search" onSubmit={search}>
          <label htmlFor="home-q" className="sr-only">
            Was willst du spielen?
          </label>
          <Search size={18} aria-hidden="true" className="home-search-icon" />
          <input
            id="home-q"
            type="search"
            className="input"
            placeholder="Was willst du spielen?"
            value={query}
            maxLength={60}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Suchen
          </button>
        </form>
      </header>

      <InstallHint />

      {firstVisit && (
        <section className="home-setup card card-pad m-enter" aria-labelledby="home-setup">
          <Sparkles size={22} aria-hidden="true" className="home-setup-icon" />
          <div>
            <h2 id="home-setup">Richte Hobbook in 20 Sekunden ein</h2>
            <p className="hint">Sag uns deine Stadt und deine Sportarten – dann siehst du hier zuerst, was bei dir läuft.</p>
          </div>
          <Link to="/willkommen" className="btn btn-primary">
            Jetzt einrichten
          </Link>
        </section>
      )}

      <section className="home-section home-now" aria-labelledby="home-now">
        <div className="home-section-head">
          <h2 id="home-now">Jetzt dran</h2>
        </div>
        {home.groups.error && <SectionError text={home.groups.error} retry={home.groups.reload} />}
        <NowCards
          loading={scheduleLoading && !home.mine.error && !home.groups.error}
          toAnswer={home.toAnswer}
          pending={home.pending}
          unread={unread}
          emailUnconfirmed={emailUnconfirmed}
          viewerId={user?._id}
          now={home.now}
          onEvent={home.applyEvent}
        />
      </section>

      <section className="home-section" aria-labelledby="home-next" aria-busy={scheduleLoading}>
        <div className="home-section-head">
          <h2 id="home-next">Als Nächstes</h2>
          <Link to="/meine-events" className="home-more">
            Alle meine Termine <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        {home.mine.error && <SectionError text={home.mine.error} retry={home.mine.reload} />}
        <NextUp event={home.next} loading={scheduleLoading && !home.mine.error} now={home.now} />
        {!scheduleLoading && (home.agenda.length > 0 || home.planned.length > 0) && (
          <WeekStrip agenda={home.agenda} planned={home.planned} now={home.now} />
        )}
      </section>

      <NearbySection
        place={place}
        sports={favourites.slice(0, 6)}
        when={when}
        sport={sport}
        onWhen={setWhen}
        onSport={setSport}
        data={home.nearby.data}
        error={home.nearby.error}
        busy={home.nearby.busy}
        reload={home.nearby.reload}
      />

      {home.saved.length > 0 && (
        <section className="home-section" aria-labelledby="home-saved">
          <div className="home-section-head">
            <h2 id="home-saved">Gemerkt</h2>
            <Link to="/meine-events?tab=gemerkt" className="home-more">
              Alle gemerkten <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <ul className="home-rail">
            {home.saved.slice(0, 8).map((e) => (
              <li key={e._id}>
                <EventCard event={e} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {home.openGroups.data.length > 0 && place.kind !== 'none' && (
        <section className="home-section" aria-labelledby="home-groups">
          <div className="home-section-head">
            <h2 id="home-groups">Stammspiele zum Mitmachen</h2>
            <Link to={`/entdecken?stamm=1${place.kind === 'city' ? `&stadt=${encodeURIComponent(place.city)}` : ''}`} className="home-more">
              Alle ansehen <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <ul className="home-week-list">
            {home.openGroups.data.map((g, i) => (
              <li key={g._id} className="m-enter" style={{ ['--i' as string]: Math.min(i, 5) }}>
                <Link to={`/stammspiel/${g._id}`} className="card card-pad open-group">
                  <span className="open-group-sport">
                    <SportIcon sport={g.sport} size={14} /> {sportLabel(g.sport)}
                  </span>
                  <span className="week-card-title">{g.name}</span>
                  <span className="hint">
                    <Repeat size={12} aria-hidden="true" /> {rhythmText(g)} · {g.location.placeName}
                  </span>
                  <span className="hint">
                    {g.memberCount} {g.memberCount === 1 ? 'Mitglied' : 'Mitglieder'}
                    {g.upcoming ? ` · nächster Termin: ${g.upcoming.counts?.in ?? g.upcoming.participantCount} von ${g.upcoming.maxParticipants} dabei` : ''}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
