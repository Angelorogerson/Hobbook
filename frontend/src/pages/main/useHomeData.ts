import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getMyEvents, listEvents, type EventListResult, type SportEvent } from '@/api/eventApi'
import { getMyGroups, listGroups, type Group } from '@/api/groupApi'
import { apiError } from '@/api/axiosInstance'
import { distanceKm, loadPlace, type LatLng } from '@/utils/geo'
import { NEAR_RADIUS_KM, rangeFor } from '@/hooks/useEventDiscovery'

/** Where "In deiner Nähe" looks: the profile city, the place last searched on this device, or everywhere. */
export type HomePlace = { kind: 'city'; city: string; fromProfile: boolean } | { kind: 'near'; near: LatLng } | { kind: 'none' }

export type NearbyWhen = 'all' | 'today' | 'tomorrow' | 'weekend'

export interface Slice<T> {
  data: T | null
  error: string
  /** Loading the first time, or refreshing (old data stays visible). */
  busy: boolean
  reload: () => void
}

type MyEvents = { created: SportEvent[]; joined: SportEvent[]; saved: SportEvent[] }

/** Open or full, and not over yet. Status alone is not enough: past games stay "open". */
export const isUpcoming = (e: SportEvent, now = new Date()) => (e.status === 'open' || e.status === 'full') && new Date(e.endAt) > now

const byStart = (a: SportEvent, b: SportEvent) => a.startAt.localeCompare(b.startAt)

export function placeFor(city: string | undefined): HomePlace {
  const c = city?.trim()
  if (c) return { kind: 'city', city: c, fromProfile: true }
  const saved = loadPlace()
  if (saved && 'city' in saved) return { kind: 'city', city: saved.city, fromProfile: false }
  if (saved && 'near' in saved) return { kind: 'near', near: saved.near }
  return { kind: 'none' }
}

/**
 * One request per section. Each keeps its own loading and error state, so a
 * failing request never empties the whole page. Results of a superseded
 * request are dropped, and old data stays on screen while new data loads.
 */
function useSlice<T>(key: string, fetcher: () => Promise<T>, fallback: string, enabled = true) {
  const [state, setState] = useState<{ data: T | null; error: string; busy: boolean }>({ data: null, error: '', busy: enabled })
  const seq = useRef(0)
  const fetchRef = useRef(fetcher)
  fetchRef.current = fetcher

  const load = useCallback(() => {
    const id = ++seq.current
    setState((s) => ({ ...s, busy: true, error: '' }))
    fetchRef
      .current()
      .then((data) => id === seq.current && setState({ data, error: '', busy: false }))
      .catch((err) => id === seq.current && setState((s) => ({ data: s.data, error: apiError(err, fallback).message, busy: false })))
  }, [fallback])

  useEffect(() => {
    if (enabled) load()
    else setState({ data: null, error: '', busy: false })
    // Drop answers of requests that belong to an old key (or an unmounted page).
    const counter = seq
    return () => {
      counter.current++
    }
  }, [key, enabled, load])

  const patch = useCallback((fn: (d: T) => T) => setState((s) => (s.data ? { ...s, data: fn(s.data) } : s)), [])
  return { ...state, reload: load, patch }
}

/** The current time, ticking once a minute (countdowns, "vorbei"). */
export function useMinuteClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(t)
  }, [])
  return now
}

const REFRESH_AFTER_MS = 60_000

export function useHomeData({
  place,
  favourites,
  when,
  sport,
}: {
  place: HomePlace
  favourites: string[]
  when: NearbyWhen
  sport: string
}) {
  const now = useMinuteClock()

  const mine = useSlice<MyEvents>('mine', getMyEvents, 'Deine Termine konnten nicht geladen werden.')
  const groups = useSlice<Group[]>('groups', getMyGroups, 'Deine Stammspiele konnten nicht geladen werden.')

  const placeKey = place.kind === 'city' ? `c:${place.city}` : place.kind === 'near' ? `n:${place.near.lat},${place.near.lng}` : 'none'
  const where = useMemo(
    () => (place.kind === 'city' ? { city: place.city } : place.kind === 'near' ? { near: place.near, radiusKm: NEAR_RADIUS_KM } : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placeKey]
  )
  const nearby = useSlice<EventListResult>(
    `${placeKey}|${when}|${sport}`,
    () => listEvents({ ...where, ...rangeFor(when), sport: sport || undefined, limit: 12 }),
    'Events in deiner Nähe konnten nicht geladen werden.'
  )
  const openGroupsSlice = useSlice<Group[]>(
    placeKey,
    () => listGroups({ city: place.kind === 'city' ? place.city : undefined, near: place.kind === 'near' ? place.near : undefined, limit: 6 }),
    'Stammspiele konnten nicht geladen werden.',
    place.kind !== 'none'
  )

  // Fresh data when coming back to the tab (another device may have answered).
  const lastLoad = useRef(Date.now())
  const refresh = useCallback(() => {
    lastLoad.current = Date.now()
    mine.reload()
    groups.reload()
    nearby.reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine.reload, groups.reload, nearby.reload])
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > REFRESH_AFTER_MS) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  /** After an action on a card: put the server's answer everywhere the event appears. */
  const applyEvent = useCallback(
    (e: SportEvent) => {
      const swap = (list: SportEvent[]) => list.map((x) => (x._id === e._id ? { ...x, ...e } : x))
      mine.patch((m) => ({ created: swap(m.created), joined: swap(m.joined), saved: swap(m.saved) }))
      groups.patch((gs) => gs.map((g) => (g.upcoming?._id === e._id ? { ...g, upcoming: { ...g.upcoming, ...e } } : g)))
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mine.patch, groups.patch]
  )

  const derived = useMemo(() => deriveHome(mine.data, groups.data, now), [mine.data, groups.data, now])

  const myGroupIds = useMemo(() => new Set((groups.data || []).map((g) => g._id)), [groups.data])
  const nearbyList = useMemo(() => {
    if (!nearby.data) return null
    const hide = derived.knownIds
    const list = nearby.data.events.filter((e) => !hide.has(e._id) && !(e.series && myGroupIds.has(e.series._id)) && isUpcoming(e, now))
    // "Für dich": your sports first, otherwise by start time (stable).
    const fav = new Set(favourites)
    if (!sport && fav.size) list.sort((a, b) => Number(fav.has(b.sport)) - Number(fav.has(a.sport)) || byStart(a, b))
    const removed = nearby.data.events.length - list.length
    return {
      events: list.slice(0, 6).map((e) => ({
        event: e,
        distance: place.kind === 'near' && e.location.lat != null && e.location.lng != null ? distanceKm(place.near, { lat: e.location.lat, lng: e.location.lng }) : undefined,
      })),
      total: Math.max(list.length, nearby.data.total - removed),
    }
  }, [nearby.data, derived.knownIds, myGroupIds, favourites, sport, place, now])

  const openGroups = useMemo(() => (openGroupsSlice.data || []).filter((g) => !myGroupIds.has(g._id)), [openGroupsSlice.data, myGroupIds])

  return {
    now,
    refresh,
    applyEvent,
    mine: { error: mine.error, busy: mine.busy, reload: mine.reload, loaded: mine.data !== null },
    groups: { error: groups.error, busy: groups.busy, reload: groups.reload, loaded: groups.data !== null },
    ...derived,
    nearby: { data: nearbyList, error: nearby.error, busy: nearby.busy, reload: nearby.reload },
    openGroups: { data: openGroups, error: openGroupsSlice.error, busy: openGroupsSlice.busy, reload: openGroupsSlice.reload },
  }
}

export interface PlannedGame {
  group: Group
  startAt: string
  opensAt: string
}

/**
 * Pure: one schedule from your own events and your Stammspiele (deduplicated
 * by id), plus what needs an answer from you. Exported for tests.
 */
export function deriveHome(mine: MyEvents | null, groups: Group[] | null, now: Date) {
  const byId = new Map<string, SportEvent>()
  for (const e of [...(mine?.created || []), ...(mine?.joined || [])]) byId.set(e._id, { ...byId.get(e._id), ...e })
  // The group's copy knows your answer and the counts; it wins.
  for (const g of groups || []) if (g.upcoming) byId.set(g.upcoming._id, { ...byId.get(g.upcoming._id), ...g.upcoming })

  const all = [...byId.values()].filter((e) => isUpcoming(e, now)).sort(byStart)
  const needsAnswer = (e: SportEvent) =>
    !!e.series && !e.isOrganizer && (e.myAnswer === null || e.myAnswer === undefined) && e.decision !== 'off' && (!e.deadlineAt || new Date(e.deadlineAt) > now)
  const notGoing = (e: SportEvent) => !!e.series && e.myAnswer === 'out'

  const toAnswer = all
    .filter(needsAnswer)
    .sort((a, b) => (a.deadlineAt || a.startAt).localeCompare(b.deadlineAt || b.startAt))
  const pending = all.filter((e) => !!e.myPendingPromotion)
  /** Your schedule: what you host, joined, wait for, or said yes to. */
  const agenda = all.filter((e) => !needsAnswer(e) && !notGoing(e) && !(e.series && !e.isOrganizer && e.myAnswer == null))
  const next = agenda.find((e) => !e.myPendingPromotion) || null

  const planned: PlannedGame[] = (groups || [])
    .filter((g) => g.nextPlanned && (!g.upcoming || g.upcoming.status === 'cancelled'))
    .map((g) => ({ group: g, startAt: g.nextPlanned!.startAt, opensAt: g.nextPlanned!.opensAt }))
    .sort((a, b) => a.startAt.localeCompare(b.startAt))

  const knownIds = new Set(byId.keys())
  const saved = (mine?.saved || []).filter((e) => isUpcoming(e, now) && !knownIds.has(e._id)).sort(byStart)

  return { agenda, next, toAnswer, pending, planned, saved, knownIds }
}
