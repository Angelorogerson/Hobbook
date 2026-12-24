import { ConnectEvent, Group } from '../models/index.js';
import { nextOccurrence } from './stammspiel.js';
import { cityKey, displayName, escapeRegex } from '../utils/text.js';

// A weekly Stammspiel only has a real game ("Spieltermin") once its answers
// open, a few days before kick-off. In between, discovery would show nothing
// and a city with regular games would look empty. This lists the NEXT planned
// game of each public Stammspiel that has no game yet, shaped like an event so
// list and map can show it. It cannot be joined or saved: it links to the Stammspiel.

const DAY = 24 * 3600 * 1000;
const MAX_GROUPS = 50;
export const PLANNED_PREFIX = 'plan-';

const idOf = (v) => (v && v._id ? String(v._id) : v ? String(v) : null);

function groupFilter(q) {
  const filter = { active: true, visibility: 'public' };
  if (q.sport?.length) filter.sport = { $in: q.sport };
  if (q.level) filter.level = { $in: [q.level, 'all'] };
  if (q.q) {
    const text = { $regex: escapeRegex(q.q), $options: 'i' };
    filter.$or = [{ name: text }, { 'location.placeName': text }];
  }
  if (q.city) {
    const key = cityKey(q.city);
    if (key) filter['location.cityKey'] = { $regex: `^${escapeRegex(key)}` };
  }
  if (q.bbox) {
    const { minLng, minLat, maxLng, maxLat } = q.bbox;
    filter['location.point'] = {
      $geoWithin: {
        $geometry: {
          type: 'Polygon',
          coordinates: [[[minLng, minLat], [maxLng, minLat], [maxLng, maxLat], [minLng, maxLat], [minLng, minLat]]],
        },
      },
    };
  } else if (q.near) {
    filter['location.point'] = { $geoWithin: { $centerSphere: [[q.near.lng, q.near.lat], (q.radiusKm ?? 25) / 6378.1] } };
  }
  return filter;
}

function serializePlanned(group, occ, viewer) {
  const viewerId = viewer ? String(viewer._id) : null;
  const organizerId = idOf(group.organizer);
  const members = (group.members || []).map((m) => idOf(m.user));
  const isOrganizer = !!viewerId && viewerId === organizerId;
  const isHost = isOrganizer || viewer?.role === 'admin' || (!!viewerId && (group.coHosts || []).map(idOf).includes(viewerId));
  const point = group.location?.point?.coordinates;
  return {
    _id: `${PLANNED_PREFIX}${group._id}`,
    planned: true,
    ...(group.isDemo && { isDemo: true }),
    // Answers open this long before kick-off; until then there is nothing to join.
    opensAt: new Date(occ.startAt.getTime() - group.openDaysBefore * DAY),
    title: group.name,
    sport: group.sport,
    description: group.description || '',
    bring: group.bring || '',
    location: {
      placeName: group.location?.placeName || '',
      address: group.location?.address || '',
      city: group.location?.city || '',
      countryCode: group.location?.countryCode || undefined,
      lat: Array.isArray(point) && point.length === 2 ? point[1] : null,
      lng: Array.isArray(point) && point.length === 2 ? point[0] : null,
    },
    startAt: occ.startAt,
    endAt: occ.endAt,
    timezone: group.timezone || 'Europe/Berlin',
    maxParticipants: group.maxParticipants,
    participantCount: 0,
    spotsLeft: group.maxParticipants,
    level: group.level || 'all',
    visibility: 'public',
    status: 'open',
    changedAt: null,
    organizer: { _id: organizerId, displayName: group.organizer?.name ? displayName(group.organizer.name) : 'Organisator' },
    joined: false,
    saved: false,
    isOrganizer,
    isHost,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
    waitlistCount: 0,
    waitlistPosition: null,
    myPendingPromotion: null,
    series: {
      _id: String(group._id),
      name: group.name,
      weekday: group.weekday,
      startTime: group.startTime,
      rsvpMode: group.rsvpMode,
      memberCount: members.length,
      isMember: !!viewerId && members.includes(viewerId),
    },
    minPlayers: group.minPlayers ?? null,
    deadlineAt: null,
    decision: 'open',
  };
}

/**
 * Planned next games for the validated discovery query `q` (see listEventsQuerySchema).
 * @returns {Promise<object[]>} event-shaped items, soonest first
 */
export async function plannedGames(q, { viewer, now = new Date() } = {}) {
  const groups = await Group.find(groupFilter(q)).populate('organizer', 'name').limit(MAX_GROUPS).lean();
  if (!groups.length) return [];

  // A Stammspiel whose current game exists (open, full or called off) is already
  // represented by that game, or deliberately absent this week.
  const withGame = new Set(
    (await ConnectEvent.distinct('group', { group: { $in: groups.map((g) => g._id) }, endAt: { $gt: now } })).map(String)
  );

  const from = new Date(Math.max(+(q.from || 0), +now));
  const out = [];
  for (const group of groups) {
    if (withGame.has(String(group._id))) continue;
    const occ = nextOccurrence(group, now);
    if (!occ) continue;
    if (occ.endAt < from) continue;
    if (q.to && occ.startAt > q.to) continue;
    out.push(serializePlanned(group, occ, viewer));
  }
  return out.sort((a, b) => a.startAt - b.startAt);
}
