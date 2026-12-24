import mongoose from 'mongoose';
import { ConnectEvent, Group } from '../models/index.js';
import { serializeEvent } from '../utils/serializeEvent.js';
import { displayName } from '../utils/text.js';
import { isBlocked } from './groupAdmin.js';
import { nextOccurrence } from './stammspiel.js';

// How a Stammspiel is loaded and what each viewer may see of it.

const D = 24 * 3600 * 1000;
const idOf = (v) => (v && v._id ? String(v._id) : v ? String(v) : null);

const EVENT_POPULATE = [
  { path: 'creator', select: 'name createdAt' },
  { path: 'participants', select: 'name' },
  { path: 'waitlist', select: 'name' },
  { path: 'responses.user', select: 'name' },
  {
    path: 'group',
    select: 'name weekday startTime rsvpMode organizer coHosts members inviteCode visibility active',
    populate: { path: 'members.user', select: 'name' },
  },
];

const loadUpcoming = (groupId, now = new Date()) =>
  ConnectEvent.findOne({ group: groupId, endAt: { $gt: now } }).sort({ startAt: 1 }).populate(EVENT_POPULATE).lean();

/** The next game of each group in one query. @returns {Promise<Map<string, object>>} by group id */
export async function upcomingByGroup(groups, now = new Date()) {
  const events = await ConnectEvent.find({ group: { $in: groups.map((g) => g._id) }, endAt: { $gt: now } })
    .sort({ startAt: 1 })
    .populate(EVENT_POPULATE)
    .lean();
  const next = new Map();
  for (const e of events) if (!next.has(idOf(e.group))) next.set(idOf(e.group), e);
  return next;
}

export async function findGroup(key) {
  if (mongoose.isValidObjectId(key)) {
    const byId = await Group.findById(key).populate('organizer', 'name').populate('coHosts', 'name').populate('members.user', 'name').populate('blocked', 'name').lean();
    if (byId) return { group: byId, viaCode: false };
  }
  if (typeof key === 'string' && /^[A-Za-z0-9]{6,12}$/.test(key)) {
    const byCode = await Group.findOne({ inviteCode: key }).populate('organizer', 'name').populate('coHosts', 'name').populate('members.user', 'name').populate('blocked', 'name').lean();
    if (byCode) return { group: byCode, viaCode: true };
  }
  return { group: null, viaCode: false };
}

export const membership = (group, user) => {
  const uid = user ? String(user._id) : null;
  const m = uid ? (group.members || []).find((x) => idOf(x.user) === uid) : null;
  const host = !!user && (user.role === 'admin' || [idOf(group.organizer), ...(group.coHosts || []).map(idOf)].includes(uid));
  return {
    isMember: !!m,
    muted: !!m?.muted,
    isHost: host,
    isOrganizer: !!uid && idOf(group.organizer) === uid,
    isBlocked: !!uid && isBlocked(group, uid),
  };
};

export async function serializeGroup(group, viewer, { viaCode = false, withEvents = true } = {}) {
  const me = membership(group, viewer);
  const insider = me.isMember || me.isHost;
  const point = group.location?.point?.coordinates;
  const out = {
    _id: String(group._id),
    name: group.name,
    sport: group.sport,
    description: group.description || '',
    bring: group.bring || '',
    level: group.level,
    location: {
      placeName: group.location?.placeName || '',
      address: group.location?.address || '',
      city: group.location?.city || '',
      lat: Array.isArray(point) ? point[1] : null,
      lng: Array.isArray(point) ? point[0] : null,
    },
    weekday: group.weekday,
    startTime: group.startTime,
    durationMin: group.durationMin,
    timezone: group.timezone,
    maxParticipants: group.maxParticipants,
    minPlayers: group.minPlayers,
    deadlineHours: group.deadlineHours,
    openDaysBefore: group.openDaysBefore,
    rsvpMode: group.rsvpMode,
    visibility: group.visibility,
    active: group.active,
    ...(group.isDemo && { isDemo: true }),
    organizer: { _id: idOf(group.organizer), displayName: group.organizer?.name ? displayName(group.organizer.name) : 'Organisator' },
    memberCount: (group.members || []).length,
    ...me,
  };
  if (insider || viaCode) out.inviteCode = group.inviteCode;
  if (insider) {
    out.members = (group.members || []).map((m) => ({
      _id: idOf(m.user),
      displayName: m.user?.name ? displayName(m.user.name) : 'Mitglied',
      joinedAt: m.joinedAt,
    }));
    out.coHosts = (group.coHosts || []).map((c) => ({ _id: idOf(c), displayName: c?.name ? displayName(c.name) : 'Mitglied' }));
  }
  if (me.isHost) {
    out.blocked = (group.blocked || []).map((b) => ({ _id: idOf(b), displayName: b?.name ? displayName(b.name) : 'Gesperrt' }));
  }

  if (withEvents) {
    const now = new Date();
    const upcoming = await loadUpcoming(group._id, now);
    out.upcoming = upcoming ? serializeEvent(upcoming, { viewer, detail: true }) : null;
    if (!upcoming && group.active) {
      const occ = nextOccurrence(group, now);
      if (occ) out.nextPlanned = { startAt: occ.startAt, opensAt: new Date(occ.startAt.getTime() - group.openDaysBefore * D) };
    }
    const past = await ConnectEvent.find({ group: group._id, endAt: { $lte: now } })
      .sort({ startAt: -1 })
      .limit(6)
      .select('startAt status decision participants')
      .lean();
    out.history = past.map((e) => ({
      _id: String(e._id),
      startAt: e.startAt,
      happened: e.status !== 'cancelled',
      participantCount: e.participants.length,
    }));
  }
  return out;
}
