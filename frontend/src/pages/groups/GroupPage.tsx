import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BellOff,
  BellRing,
  CalendarClock,
  Check,
  Copy,
  MapPin,
  MessageCircle,
  Pencil,
  Printer,
  Repeat,
  Send,
  SkipForward,
  Users,
  XCircle,
  Ban,
} from 'lucide-react'
import {
  getGroup,
  inviteUrl,
  joinGroup,
  muteGroup,
  remindNonResponders,
  rhythmText,
  WEEKDAYS,
  type Group,
} from '@/api/groupApi'
import type { SportEvent } from '@/api/eventApi'
import { apiError } from '@/api/axiosInstance'
import { useAuthContext } from '@/store/AuthContext'
import GroupDialogs, { type GroupDialog } from './GroupDialogs'
import GroupMembers from './GroupMembers'
import QuickJoin from '@/components/series/QuickJoin'
import AnswerCard, { decisionLabel } from '@/components/series/AnswerCard'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import { DateTile, EmptyState } from '@/components/ui/DataPieces'
import SportIcon from '@/components/ui/SportIcon'
import { useToast } from '@/components/ui/Toast'
import { levelLabel, sportColor, sportLabel } from '@/constants/sports'
import { formatEventDate, formatShortWhen, routeLink } from '@/utils/format'
import '@/components/series/series.css'
import { SwapIcon, useFlash } from '@/components/ui/SwapIcon'
import { celebrate } from '@/utils/celebrate'
import './GroupPage.css'
import { usePageTitle } from '@/hooks/usePageTitle'

/** The line people paste into their WhatsApp group: date, count, status, link. */
export function whatsappStatus(g: Group, e: SportEvent | null | undefined) {
  const url = g.inviteCode ? inviteUrl(g.inviteCode) : window.location.href
  if (!e) return `${g.name}: ${rhythmText(g)} · ${url}`
  const when = formatShortWhen(e.startAt, e.timezone)
  const count = `${e.counts?.in ?? e.participantCount}/${e.maxParticipants} dabei`
  const label = decisionLabel(e)
  const status =
    label === 'Findet statt' ? 'findet statt ✅' : label === 'Fällt aus' ? 'fällt aus ❌' : `ab ${e.minPlayers} findet's statt – bist du dabei?`
  return `${g.name} ${when} · ${count} · ${status}\n${url}`
}

const whatsappLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`

export default function GroupPage() {
  const { key = '' } = useParams<{ key: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { authState } = useAuthContext()
  const toast = useToast()
  const [copied, flash] = useFlash()
  const viewerId = authState.user?._id

  const [group, setGroup] = useState<Group | null>(null)
  usePageTitle(group?.name)
  const [error, setError] = useState<{ message: string; status?: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<GroupDialog>(null)
  const arrival = (location.state as { created?: boolean; updated?: boolean; appliedToUpcoming?: boolean; resume?: string } | null) || {}

  useEffect(() => {
    let active = true
    setError(null)
    getGroup(key)
      .then((g) => active && setGroup(g))
      .catch((err) => active && setError(apiError(err, 'Stammspiel konnte nicht geladen werden.')))
    return () => {
      active = false
    }
  }, [key, authState.isLoggedIn])

  // A guest tapped "Mitmachen", signed in, and comes back: finish joining once.
  const resumed = useRef(false)
  useEffect(() => {
    if (arrival.resume !== 'group' || resumed.current || !group || !authState.isLoggedIn) return
    resumed.current = true
    navigate(location.pathname, { replace: true, state: null })
    if (!group.isMember) act(() => joinGroup(group._id, group.inviteCode), 'Willkommen! Du bist jetzt beim Stammspiel.')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrival.resume, group, authState.isLoggedIn])

  if (error) {
    return (
      <div className="page">
        <EmptyState
          icon={<AlertTriangle size={24} aria-hidden="true" />}
          title={error.status === 404 ? 'Stammspiel nicht gefunden' : 'Fehler'}
          action={
            <Link to="/entdecken" className="btn btn-primary">
              Events entdecken
            </Link>
          }
        >
          {error.status === 404 ? 'Der Link stimmt nicht mehr, oder das Stammspiel ist nur für Mitglieder sichtbar.' : error.message}
        </EmptyState>
      </div>
    )
  }
  if (!group) return <LoadingSpinner fullScreen />

  async function act(fn: () => Promise<Group>, success?: string) {
    setBusy(true)
    try {
      setGroup(await fn())
      if (success) toast(success)
    } catch (err) {
      toast(apiError(err).message, 'danger')
    } finally {
      setBusy(false)
    }
  }

  const upcoming = group.upcoming
  const insider = group.isMember || group.isHost
  const link = group.inviteCode ? inviteUrl(group.inviteCode) : ''
  const statusText = whatsappStatus(group, upcoming)
  const inviteText = `Wir spielen ${rhythmText(group, true)} ${sportLabel(group.sport)} – ${group.location.placeName}. Sag hier zu, dann weißt du jede Woche, ob's stattfindet: ${link}`
  const endTime = (() => {
    const [h, m] = group.startTime.split(':').map(Number)
    const t = h * 60 + m + group.durationMin
    return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
  })()

  const copy = async (text: string, done: string, key = 'link', from?: HTMLElement | null) => {
    try {
      await navigator.clipboard.writeText(text)
      flash(key)
      // The first share of a fresh Stammspiel is a moment: a ball flies out of the button
      if (key === 'invite') celebrate(from, { count: 8, ring: false })
      toast(done)
    } catch {
      toast('Kopieren hat nicht geklappt – markiere den Text von Hand.', 'danger')
    }
  }

  const requireLogin = () => navigate('/login', { state: { from: location.pathname, intent: 'group' } })
  const setUpcoming = (e: SportEvent) => setGroup((g) => (g ? { ...g, upcoming: e } : g))
  const hasCoords = group.location.lat !== null && group.location.lng !== null

  return (
    <div className="page group-page" style={{ ['--sport-color' as string]: sportColor(group.sport) }}>
      <header className="group-head">
        <p className="group-kicker">
          <SportIcon sport={group.sport} size={16} /> {sportLabel(group.sport)} · <Repeat size={14} aria-hidden="true" /> Stammspiel
          {group.isDemo && <span className="badge badge-neutral">Beispiel</span>}
          {group.visibility === 'unlisted' && <span className="badge badge-neutral">Nur per Link</span>}
          {!group.active && <span className="badge badge-cancelled">Beendet</span>}
        </p>
        <h1 className="page-title">{group.name}</h1>
        <p className="group-rhythm">
          <CalendarClock size={18} aria-hidden="true" /> Jeden {WEEKDAYS[group.weekday]}, {group.startTime}–{endTime} Uhr
        </p>
        <p className="group-place">
          <MapPin size={18} aria-hidden="true" /> {group.location.placeName}
          {group.location.city ? `, ${group.location.city}` : ''}
          {hasCoords && (
            <a href={routeLink(group.location.lat!, group.location.lng!)} target="_blank" rel="noreferrer" className="group-route">
              Route
            </a>
          )}
        </p>
        <p className="group-meta">
          <Users size={16} aria-hidden="true" /> {group.memberCount} {group.memberCount === 1 ? 'Mitglied' : 'Mitglieder'} · ab {group.minPlayers}{' '}
          Zusagen findet's statt · max. {group.maxParticipants} · {levelLabel(group.level)} · organisiert von{' '}
          {group.organizer._id ? <Link to={`/leute/${group.organizer._id}`}>{group.organizer.displayName}</Link> : group.organizer.displayName}
        </p>
      </header>

      {arrival.created && group.inviteCode && (
        <section className="card card-pad invite-step" aria-labelledby="invite-title">
          <h2 id="invite-title">
            <span className="invite-check" aria-hidden="true">
              <Check size={20} />
            </span>{' '}
            Dein Stammspiel läuft. Jetzt einmal einladen.
          </h2>
          <p>
            Poste den Link einmal in eurer Gruppe. Ab dann fragt Hobbook jede Woche alle, wer dabei ist, erinnert nur die, die noch nicht geantwortet
            haben, und sagt Bescheid, ob es stattfindet.
          </p>
          <div className="invite-actions">
            <a className="btn btn-primary" href={whatsappLink(inviteText)} target="_blank" rel="noreferrer">
              <MessageCircle size={18} aria-hidden="true" /> In WhatsApp teilen
            </a>
            <button type="button" className="btn btn-secondary invite-copy" onClick={(e) => copy(link, 'Link kopiert', 'invite', e.currentTarget)}>
              <SwapIcon done={copied === 'invite'}>
                <Copy size={16} />
              </SwapIcon>{' '}
              Link kopieren
            </button>
          </div>
          <p className="invite-link num">
            <span>{link}</span>
          </p>
        </section>
      )}
      {arrival.updated && (
        <p className="notice notice-success" role="status">
          <Check size={18} aria-hidden="true" />{' '}
          {arrival.appliedToUpcoming
            ? 'Gespeichert – auch für den offenen Termin. Wer zugesagt hat, weiß Bescheid, falls sich Zeit oder Ort geändert haben.'
            : 'Gespeichert. Gilt ab dem nächsten Termin, der noch nicht geöffnet ist.'}
        </p>
      )}

      {group.isBlocked && (
        <p className="notice notice-warning" role="status">
          <Ban size={18} aria-hidden="true" /> Du kannst diesem Stammspiel nicht beitreten.
        </p>
      )}

      {!group.isMember && group.active && !group.isBlocked && (
        <section className="card card-pad join-group-card">
          <div>
            <h2>Spielst du mit?</h2>
            <p>Werde Mitglied: Du bekommst jede Woche eine kurze Frage und antwortest mit einem Tipp. Kostenlos, kein Gruppenchat.</p>
          </div>
          {authState.isLoggedIn ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={busy}
              onClick={() => act(() => joinGroup(group._id, group.inviteCode), 'Willkommen! Du bist jetzt beim Stammspiel.')}
            >
              Mitmachen
            </button>
          ) : (
            // Guests join with name and email only: no password, no detour.
            <QuickJoin
              groupKey={group._id}
              onLogin={requireLogin}
              onJoined={(g) => {
                setGroup(g)
                toast('Willkommen! Du bist jetzt beim Stammspiel.')
              }}
            />
          )}
        </section>
      )}

      <div className="group-grid">
        <div className="group-main">
          <section aria-labelledby="next-title" className="group-next">
            <h2 id="next-title" className="section-title">
              Nächster Termin
            </h2>
            {upcoming ? (
              <article key={upcoming._id} className="card card-pad next-card week-enter">
                <div className="next-card-head">
                  <DateTile iso={upcoming.startAt} timeZone={upcoming.timezone} size="lg" />
                  <div>
                    <p className="next-card-when">
                      {(() => {
                        const { day, time } = formatEventDate(upcoming.startAt, upcoming.endAt, upcoming.timezone)
                        return `${day}, ${time}`
                      })()}
                    </p>
                    <Link to={`/events/${upcoming._id}`} className="next-card-link">
                      Zum Termin <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
                <AnswerCard event={upcoming} onChange={setUpcoming} viewerId={viewerId} onNeedLogin={requireLogin} />
              </article>
            ) : group.nextPlanned ? (
              <div className="card card-pad next-card">
                <p>
                  <strong>{formatShortWhen(group.nextPlanned.startAt, group.timezone)}</strong> – die Einladung kommt{' '}
                  {formatShortWhen(group.nextPlanned.opensAt, group.timezone)}.
                </p>
              </div>
            ) : (
              <p className="notice">Kein Termin geplant.</p>
            )}
          </section>

          {group.isHost && group.active && (
            <section className="card card-pad host-tools" aria-labelledby="host-title">
              <h2 id="host-title">Für Organisator:innen</h2>
              <div className="host-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy || !upcoming || upcoming.decision !== 'open' || !upcoming.counts?.noAnswer}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      const r = await remindNonResponders(group._id)
                      setGroup(r.group)
                      toast(r.reminded ? `${r.reminded} ${r.reminded === 1 ? 'Person' : 'Leute'} erinnert` : 'Alle haben schon geantwortet')
                    } catch (err) {
                      toast(apiError(err).message, 'danger')
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <BellRing size={16} aria-hidden="true" /> Erinnern
                  {upcoming?.counts?.noAnswer ? ` (${upcoming.counts.noAnswer} ohne Antwort)` : ''}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => copy(statusText, 'Status kopiert – jetzt in WhatsApp einfügen', 'status')}>
                  <SwapIcon done={copied === 'status'}>
                    <Copy size={16} />
                  </SwapIcon>{' '}
                  Status für WhatsApp kopieren
                </button>
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDialog('skip')}>
                  <SkipForward size={16} aria-hidden="true" /> Diese Woche aussetzen
                </button>
                <Link to={`/stammspiel/${group._id}/bearbeiten`} className="btn btn-secondary">
                  <Pencil size={16} aria-hidden="true" /> Bearbeiten
                </Link>
                <Link to={`/stammspiel/${group._id}/aushang`} className="btn btn-secondary">
                  <Printer size={16} aria-hidden="true" /> Aushang drucken
                </Link>
              </div>
              <p className="hint">
                Hobbook erinnert automatisch einmal vor der Frist – nur wer noch nicht geantwortet hat. Erinnern per Hand geht alle 6 Stunden.
              </p>
            </section>
          )}

          {group.description && (
            <section className="group-about">
              <h2 className="section-title">Worum geht's</h2>
              <p>{group.description}</p>
              {group.bring && <p className="hint">Mitbringen: {group.bring}</p>}
            </section>
          )}

          {group.history && group.history.length > 0 && (
            <section className="group-history" aria-labelledby="history-title">
              <h2 id="history-title" className="section-title">
                Letzte Wochen
              </h2>
              <ul>
                {group.history.map((h) => (
                  <li key={h._id}>
                    <Link to={`/events/${h._id}`}>{formatShortWhen(h.startAt, group.timezone)}</Link>
                    <span className={h.happened ? 'is-on' : 'is-off'}>
                      {h.happened ? `fand statt · ${h.participantCount} dabei` : 'fiel aus'}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="group-side">
          {insider && group.inviteCode && !arrival.created && (
            <section className="card card-pad">
              <h2 className="section-title">Leute einladen</h2>
              <p className="hint">Wer den Link hat, kann beitreten und antworten.</p>
              <div className="invite-actions">
                <a className="btn btn-secondary btn-sm" href={whatsappLink(inviteText)} target="_blank" rel="noreferrer">
                  <Send size={14} aria-hidden="true" /> WhatsApp
                </a>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => copy(link, 'Link kopiert', 'members')}>
                  <SwapIcon done={copied === 'members'} size={14}>
                    <Copy size={14} />
                  </SwapIcon>{' '}
                  Link kopieren
                </button>
              </div>
            </section>
          )}

          <GroupMembers group={group} viewerId={viewerId} busy={busy} act={act} />

          {group.isMember && (
            <section className="card card-pad group-settings">
              <h2 className="section-title">Deine Einstellungen</h2>
              <label className="check-row">
                <input type="checkbox" checked={group.muted} disabled={busy} onChange={(e) => act(() => muteGroup(group._id, e.target.checked))} />
                <span>
                  <strong className="mute-title">
                    {group.muted ? <BellOff size={16} aria-hidden="true" /> : <BellRing size={16} aria-hidden="true" />} Stummschalten
                  </strong>
                  <span className="hint">Keine E-Mails und Push für dieses Stammspiel. Absagen und Änderungen bekommst du trotzdem.</span>
                </span>
              </label>
              {!group.isOrganizer && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDialog('leave')}>
                  Stammspiel verlassen
                </button>
              )}
              {group.isOrganizer && group.active && (
                <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={() => setDialog('end')}>
                  <XCircle size={14} aria-hidden="true" /> Stammspiel beenden
                </button>
              )}
            </section>
          )}
        </aside>
      </div>

      <GroupDialogs group={group} dialog={dialog} onClose={() => setDialog(null)} act={act} />
    </div>
  )
}
