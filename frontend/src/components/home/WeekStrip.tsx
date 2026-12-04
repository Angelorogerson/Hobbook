import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { Clock } from 'lucide-react'
import { eventPath, type SportEvent } from '@/api/eventApi'
import type { PlannedGame } from '@/pages/main/useHomeData'
import SportIcon from '@/components/ui/SportIcon'
import { sportColor, sportLabel } from '@/constants/sports'

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
const time = (iso: string) => new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const weekday = (d: Date, style: 'short' | 'long') => new Intl.DateTimeFormat('de-DE', { weekday: style }).format(d)

type Item = { kind: 'event'; event: SportEvent } | { kind: 'planned'; game: PlannedGame }
const itemStart = (i: Item) => (i.kind === 'event' ? i.event.startAt : i.game.startAt)
const itemSport = (i: Item) => (i.kind === 'event' ? i.event.sport : i.game.group.sport)

function itemStatus(e: SportEvent) {
  if (e.isOrganizer) return 'du organisierst'
  if (e.myPendingPromotion) return 'nachgerückt – bitte bestätigen'
  if (e.waitlistPosition) return `Warteliste, Platz ${e.waitlistPosition}`
  if (e.myAnswer === 'waiting') return 'Warteliste'
  return 'dabei'
}

/**
 * The next seven days as tabs. Days with games carry a dot in the sport's
 * colour (hollow: answers are not open yet). Arrow keys move between days.
 */
export default function WeekStrip({ agenda, planned, now }: { agenda: SportEvent[]; planned: PlannedGame[]; now: Date }) {
  const todayKey = dayKey(now)
  const days = useMemo(() => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey])

  const byDay = useMemo(() => {
    const map = new Map<string, Item[]>()
    const add = (iso: string, item: Item) => {
      const k = dayKey(new Date(iso))
      map.set(k, [...(map.get(k) || []), item])
    }
    agenda.forEach((event) => add(event.startAt, { kind: 'event', event }))
    planned.forEach((game) => add(game.startAt, { kind: 'planned', game }))
    map.forEach((list) => list.sort((a, b) => itemStart(a).localeCompare(itemStart(b))))
    return map
  }, [agenda, planned])

  const firstBusy = days.findIndex((d) => byDay.has(dayKey(d)))
  const [picked, setPicked] = useState<number | null>(null)
  const selected = picked ?? Math.max(0, firstBusy)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  const onKey = (ev: KeyboardEvent) => {
    const to =
      ev.key === 'ArrowRight' ? (selected + 1) % 7 : ev.key === 'ArrowLeft' ? (selected + 6) % 7 : ev.key === 'Home' ? 0 : ev.key === 'End' ? 6 : null
    if (to === null) return
    ev.preventDefault()
    setPicked(to)
    tabs.current[to]?.focus()
  }

  const day = days[selected]
  const items = byDay.get(dayKey(day)) || []
  const dayName = selected === 0 ? 'Heute' : selected === 1 ? 'Morgen' : weekday(day, 'long')

  return (
    <div className="week-strip">
      <div role="tablist" aria-label="Deine nächsten sieben Tage" className="week-days" onKeyDown={onKey}>
        {days.map((d, i) => {
          const list = byDay.get(dayKey(d)) || []
          const label = `${i === 0 ? 'Heute' : i === 1 ? 'Morgen' : weekday(d, 'long')}, ${d.getDate()}.${list.length ? `, ${list.length} ${list.length === 1 ? 'Termin' : 'Termine'}` : ''}`
          return (
            <button
              key={dayKey(d)}
              ref={(el) => (tabs.current[i] = el)}
              type="button"
              role="tab"
              id={`week-tab-${i}`}
              aria-selected={i === selected}
              aria-controls="week-panel"
              aria-label={label}
              tabIndex={i === selected ? 0 : -1}
              className={`week-day${i === selected ? ' is-selected' : ''}${i === 0 ? ' is-today' : ''}`}
              onClick={() => setPicked(i)}
            >
              <span className="week-day-name">{i === 0 ? 'Heute' : weekday(d, 'short').replace('.', '')}</span>
              <span className="week-day-num num">{d.getDate()}</span>
              <span className="week-dots" aria-hidden="true">
                {list.slice(0, 3).map((it, j) => (
                  <span key={j} className={`week-dot${it.kind === 'planned' ? ' is-planned' : ''}`} style={{ ['--sport-color' as string]: sportColor(itemSport(it)) }} />
                ))}
              </span>
            </button>
          )
        })}
      </div>
      <div role="tabpanel" id="week-panel" aria-labelledby={`week-tab-${selected}`} className="week-panel" tabIndex={0}>
        {items.length === 0 ? (
          <p className="hint">
            {dayName}: nichts geplant. <Link to="/entdecken">Was läuft da?</Link>
          </p>
        ) : (
          <ul className="week-items" key={selected}>
            {items.map((it) =>
              it.kind === 'event' ? (
                <li key={it.event._id} className="week-item m-fade-in" style={{ ['--sport-color' as string]: sportColor(it.event.sport) }}>
                  <span className="week-item-time num">{time(it.event.startAt)}</span>
                  <span className="week-item-body">
                    <Link to={eventPath(it.event)} className="week-item-title">
                      {it.event.series?.name || it.event.title}
                    </Link>
                    <span className="hint">
                      <SportIcon sport={it.event.sport} size={12} /> {sportLabel(it.event.sport)} · {itemStatus(it.event)}
                    </span>
                  </span>
                </li>
              ) : (
                <li key={`plan-${it.game.group._id}`} className="week-item week-item--planned m-fade-in" style={{ ['--sport-color' as string]: sportColor(it.game.group.sport) }}>
                  <span className="week-item-time num">{time(it.game.startAt)}</span>
                  <span className="week-item-body">
                    <Link to={`/stammspiel/${it.game.group._id}`} className="week-item-title">
                      {it.game.group.name}
                    </Link>
                    <span className="hint">
                      <Clock size={12} aria-hidden="true" /> {openText(it.game.opensAt, now)}
                    </span>
                  </span>
                </li>
              )
            )}
          </ul>
        )}
      </div>
    </div>
  )
}

/** "Zusagen öffnen am Samstag" / "Zusagen öffnen in Kürze". */
export function openText(opensAt: string, now: Date) {
  const d = new Date(opensAt)
  if (d <= now) return 'Zusagen öffnen in Kürze'
  return `Zusagen öffnen am ${weekday(d, 'long')}`
}
