import type { EventInput, EventLevel, EventVisibility, SportEvent } from '@/api/eventApi'
import type { Group, GroupInput, RsvpMode } from '@/api/groupApi'
import type { RecentPlace } from '@/api/placesApi'
import type { PickedLocation } from '@/components/map/LocationPicker'
import { browserTimeZone, fromLocalInputs, toLocalInputs } from '@/utils/format'

/*
 * Pure logic of the event form (create, edit, copy, Stammspiel): form state,
 * defaults, conversions to API input, validation. No React in here.
 */

export interface FormState {
  sport: string
  title: string
  date: string
  startTime: string
  endTime: string
  maxParticipants: string
  level: EventLevel
  description: string
  /** Optional one-liner: what to bring. */
  bring?: string
  visibility: EventVisibility
  location: PickedLocation
  /** Stammspiel: repeats every week on `weekday` (1 = Monday … 7 = Sunday). */
  weekly: boolean
  weekday: number
  minPlayers: string
  deadlineHours: string
  openDaysBefore: string
  rsvpMode: RsvpMode
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a local yyyy-mm-dd date. */
export const isoWeekdayOf = (date: string) => {
  const d = new Date(`${date}T12:00:00`)
  return d.getDay() === 0 ? 7 : d.getDay()
}

/** Suggested minimum: about 60 % of the spots, at least 2. */
export const suggestedMin = (max: number) => Math.max(2, Math.min(max, Math.round(max * 0.6)))

export const DEADLINES = [1, 2, 3, 6, 12, 24]

/** Local YYYY-MM-DD for a day offset from today (0 = today). */
export function dayInput(offset: number, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** HH:MM plus minutes, wrapping past midnight (the form treats that as "next day"). */
export function addMinutes(time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export const minutesBetween = (start: string, end: string) => {
  const [sh, sm] = start.split(':').map(Number)
  const [eh, em] = end.split(':').map(Number)
  if (![sh, sm, eh, em].every(Number.isFinite)) return null
  return (((eh * 60 + em - (sh * 60 + sm)) % 1440) + 1440) % 1440
}

export const DURATIONS = [
  { minutes: 60, label: '1 Std.' },
  { minutes: 90, label: '1,5 Std.' },
  { minutes: 120, label: '2 Std.' },
  { minutes: 180, label: '3 Std.' },
]

/** Day shortcuts: today, tomorrow and the coming Saturday/Sunday when they are further away. */
export function dayChoices(now = new Date()) {
  const out = [
    { value: dayInput(0, now), label: 'Heute' },
    { value: dayInput(1, now), label: 'Morgen' },
  ]
  for (let i = 2; i <= 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
    if (d.getDay() === 6) out.push({ value: dayInput(i, now), label: 'Samstag' })
    if (d.getDay() === 0) out.push({ value: dayInput(i, now), label: 'Sonntag' })
  }
  return out
}

// Sensible defaults: tomorrow evening for two hours, ten people, open to everyone.
export const emptyForm = (): FormState => ({
  sport: '',
  title: '',
  date: dayInput(1),
  startTime: '18:00',
  endTime: '20:00',
  maxParticipants: '10',
  level: 'all',
  description: '',
  bring: '',
  visibility: 'public',
  location: { placeName: '', address: '', city: '', lat: null, lng: null },
  weekly: false,
  weekday: isoWeekdayOf(dayInput(1)),
  minPlayers: '6',
  deadlineHours: '3',
  openDaysBefore: '5',
  rsvpMode: 'ask',
})

export function fromEvent(e: SportEvent): FormState {
  const s = toLocalInputs(e.startAt)
  const en = toLocalInputs(e.endAt)
  return {
    sport: e.sport,
    title: e.title,
    date: s.date,
    startTime: s.time,
    endTime: en.time,
    maxParticipants: String(e.maxParticipants),
    level: e.level,
    description: e.description,
    bring: e.bring || '',
    visibility: e.visibility,
    location: { ...e.location },
    weekly: false,
    weekday: isoWeekdayOf(s.date),
    minPlayers: '6',
    deadlineHours: '3',
    openDaysBefore: '5',
    rsvpMode: 'ask',
  }
}

/**
 * "Nochmal veranstalten": the next start on the same weekday at the same local
 * time that lies in the future (original start + 7 days × n, n ≥ 1). Counted in
 * calendar days, so a clock change in between does not move the time of day.
 */
export function nextWeeklyStart(startAt: string, now = new Date()): Date {
  const s = new Date(startAt)
  if (Number.isNaN(s.getTime())) return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 18, 0)
  const weeksLater = (n: number) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7 * n, s.getHours(), s.getMinutes())
  let n = Math.max(1, Math.floor((now.getTime() - s.getTime()) / (7 * 24 * 3600 * 1000)))
  while (weeksLater(n) <= now) n += 1
  return weeksLater(n)
}

/** A copy of an event for the create form: everything but the date is taken over. */
export function fromCopy(e: SportEvent, now = new Date()): FormState {
  const date = toLocalInputs(nextWeeklyStart(e.startAt, now).toISOString()).date
  return { ...fromEvent(e), date, weekday: isoWeekdayOf(date) }
}

/** Same place = same name and the same spot to about 10 m (as the server de-duplicates). */
export const samePlace = (a: PickedLocation, b: RecentPlace) =>
  a.lat !== null &&
  a.lng !== null &&
  a.placeName.trim().toLowerCase() === b.placeName.trim().toLowerCase() &&
  a.lat.toFixed(4) === b.lat.toFixed(4) &&
  a.lng.toFixed(4) === b.lng.toFixed(4)

export function fromGroup(g: Group): FormState {
  const base = emptyForm()
  return {
    ...base,
    sport: g.sport,
    title: g.name,
    startTime: g.startTime,
    endTime: addMinutes(g.startTime, g.durationMin),
    maxParticipants: String(g.maxParticipants),
    level: g.level,
    description: g.description,
    bring: g.bring || '',
    visibility: g.visibility,
    location: { ...g.location },
    weekly: true,
    weekday: g.weekday,
    minPlayers: String(g.minPlayers),
    deadlineHours: String(g.deadlineHours),
    openDaysBefore: String(g.openDaysBefore),
    rsvpMode: g.rsvpMode,
  }
}

/** Compute start/end; an end time before the start time means "the next day". */
export function computeTimes(f: FormState) {
  const startAt = fromLocalInputs(f.date, f.startTime)
  let endAt = fromLocalInputs(f.date, f.endTime)
  if (startAt && endAt && new Date(endAt) <= new Date(startAt)) {
    endAt = new Date(new Date(endAt).getTime() + 24 * 3600 * 1000).toISOString()
  }
  return { startAt, endAt }
}

/** Error summary targets (WCAG 3.3.1: errors identified and reachable). */
export const FIELD_LINKS: Record<string, { id: string; label: string }> = {
  sport: { id: 'ev-sport-football', label: 'Sportart' },
  title: { id: 'ev-title', label: 'Titel' },
  description: { id: 'ev-desc', label: 'Beschreibung' },
  bring: { id: 'ev-bring', label: 'Mitbringen' },
  startAt: { id: 'ev-date', label: 'Datum / Beginn' },
  endAt: { id: 'ev-end', label: 'Ende' },
  maxParticipants: { id: 'ev-max', label: 'Maximale Teilnehmende' },
  minPlayers: { id: 'ev-min', label: 'Mindestens' },
  weekday: { id: 'ev-weekday-1', label: 'Wochentag' },
  name: { id: 'ev-title', label: 'Name' },
  durationMin: { id: 'ev-end', label: 'Ende' },
  'location.placeName': { id: 'loc-place', label: 'Treffpunkt' },
  'location.address': { id: 'loc-address', label: 'Adresse' },
  'location.city': { id: 'loc-city', label: 'Stadt' },
  'location.lat': { id: 'loc-search', label: 'Ort auf der Karte' },
}

export function validateForm(f: FormState, now = new Date()): Record<string, string> {
  const e: Record<string, string> = {}
  if (!f.sport) e.sport = 'Bitte wähle eine Sportart'
  if (f.title.trim().length < 3) e.title = 'Der Titel braucht mindestens 3 Zeichen'
  if (f.title.trim().length > 100) e.title = 'Der Titel darf höchstens 100 Zeichen haben'
  const max = Number(f.maxParticipants)
  if (f.weekly) {
    if (!(f.weekday >= 1 && f.weekday <= 7)) e.weekday = 'Bitte wähle einen Wochentag'
    if (!/^\d{2}:\d{2}$/.test(f.startTime)) e.startAt = 'Bitte gib eine gültige Startzeit an'
    const mins = minutesBetween(f.startTime, f.endTime)
    if (!f.endTime || mins === null) e.endAt = 'Bitte gib eine Endzeit an'
    else if (mins < 30 || mins > 480) e.endAt = 'Ein Stammspiel dauert 30 Minuten bis 8 Stunden'
    const min = Number(f.minPlayers)
    if (!Number.isInteger(min) || min < 2) e.minPlayers = 'Mindestens 2'
    else if (Number.isInteger(max) && min > max) e.minPlayers = 'Darf nicht über dem Maximum liegen'
  } else {
    const { startAt, endAt } = computeTimes(f)
    if (!f.date) e.startAt = 'Bitte wähle ein Datum'
    else if (!startAt) e.startAt = 'Bitte gib eine gültige Startzeit an'
    else if (new Date(startAt) <= now) e.startAt = 'Die Startzeit muss in der Zukunft liegen'
    if (!f.endTime || !endAt) e.endAt = 'Bitte gib eine Endzeit an'
    else if (startAt && new Date(endAt).getTime() - new Date(startAt).getTime() > 24 * 3600 * 1000)
      e.endAt = 'Ein Event darf höchstens 24 Stunden dauern'
  }
  if (!Number.isInteger(max) || max < 2 || max > 100) e.maxParticipants = 'Bitte 2 bis 100 Teilnehmende angeben'
  if (f.description.length > 2000) e.description = 'Höchstens 2000 Zeichen'
  if ((f.bring || '').length > 200) e.bring = 'Höchstens 200 Zeichen'
  if (!f.location.placeName.trim()) e['location.placeName'] = 'Bitte gib den Treffpunkt an'
  if (!f.location.address.trim()) e['location.address'] = 'Bitte gib eine Adresse an'
  if (!f.location.city.trim()) e['location.city'] = 'Bitte gib die Stadt an'
  if (f.location.lat === null || f.location.lng === null) e['location.lat'] = 'Bitte setze einen Pin'
  return e
}

export function toInput(f: FormState): EventInput {
  const { startAt, endAt } = computeTimes(f)
  return {
    sport: f.sport,
    title: f.title.trim(),
    description: f.description.trim(),
    bring: (f.bring || '').trim(),
    startAt: startAt!,
    endAt: endAt!,
    timezone: browserTimeZone(),
    maxParticipants: Number(f.maxParticipants),
    level: f.level,
    visibility: f.visibility,
    location: {
      placeName: f.location.placeName.trim(),
      address: f.location.address.trim(),
      city: f.location.city.trim(),
      countryCode: f.location.countryCode,
      lat: f.location.lat!,
      lng: f.location.lng!,
    },
  }
}

export function toGroupInput(f: FormState): GroupInput {
  return {
    name: f.title.trim(),
    sport: f.sport,
    description: f.description.trim(),
    bring: (f.bring || '').trim(),
    level: f.level,
    visibility: f.visibility,
    weekday: f.weekday,
    startTime: f.startTime,
    durationMin: minutesBetween(f.startTime, f.endTime) || 120,
    timezone: browserTimeZone(),
    maxParticipants: Number(f.maxParticipants),
    minPlayers: Number(f.minPlayers),
    deadlineHours: Number(f.deadlineHours),
    openDaysBefore: Number(f.openDaysBefore),
    rsvpMode: f.rsvpMode,
    location: {
      placeName: f.location.placeName.trim(),
      address: f.location.address.trim(),
      city: f.location.city.trim(),
      countryCode: f.location.countryCode,
      lat: f.location.lat!,
      lng: f.location.lng!,
    },
  }
}

/** Only send what changed when editing (a started-but-unchanged start time must not be re-validated). */
export function diff(original: SportEvent, next: EventInput): Partial<EventInput> {
  const out: Partial<EventInput> = {}
  ;(['sport', 'title', 'description', 'maxParticipants', 'level', 'visibility'] as const).forEach((k) => {
    if (next[k] !== original[k]) (out as Record<string, unknown>)[k] = next[k]
  })
  if ((next.bring || '') !== (original.bring || '')) out.bring = next.bring || ''
  if (+new Date(next.startAt) !== +new Date(original.startAt)) out.startAt = next.startAt
  if (+new Date(next.endAt) !== +new Date(original.endAt)) out.endAt = next.endAt
  const l = original.location
  const n = next.location
  if (l.placeName !== n.placeName || l.address !== n.address || l.city !== n.city || l.lat !== n.lat || l.lng !== n.lng) {
    out.location = n
  }
  return out
}
