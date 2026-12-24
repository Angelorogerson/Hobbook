import { ConnectEvent, Group } from '../models/index.js';
import { demoFields } from '../middleware/demo.js';
import { notifyAlertsForGroup } from '../services/alerts.js';
import { ACTIVE } from '../services/attendance.js';
import { cancelWithNotice, notifyChanged, toLocationDoc } from '../services/events.js';
import { findGroup, membership, serializeGroup, upcomingByGroup } from '../services/groupView.js';
import { ensureOccurrence, newInviteCode, nextOccurrence, nudge } from '../services/stammspiel.js';
import { loadForHost, notFound, reply } from '../utils/groupResponses.js';
import { serializeEvent } from '../utils/serializeEvent.js';
import { cityKey, escapeRegex } from '../utils/text.js';
import { addDays, isoWeekday, localDateKey, zonedTimeToUtc } from '../utils/time.js';

// Creating, finding, changing and ending a Stammspiel.

const H = 3600 * 1000;
const D = 24 * H;
const MANUAL_NUDGE_GAP_MS = 6 * H;

/** POST /api/groups — create a Stammspiel and its first game right away. */
export const createGroup = async (req, res) => {
  const b = req.validated.body;
  let group;
  for (let attempt = 0; attempt < 5 && !group; attempt += 1) {
    try {
      group = await Group.create({
        name: b.name,
        sport: b.sport,
        description: b.description || '',
        bring: b.bring || '',
        level: b.level || 'all',
        visibility: b.visibility || 'public',
        location: toLocationDoc(b.location),
        organizer: req.user._id,
        weekday: b.weekday,
        startTime: b.startTime,
        durationMin: b.durationMin,
        timezone: b.timezone || 'Europe/Berlin',
        maxParticipants: b.maxParticipants,
        minPlayers: Math.min(b.minPlayers, b.maxParticipants),
        deadlineHours: b.deadlineHours ?? 3,
        openDaysBefore: b.openDaysBefore ?? 5,
        rsvpMode: b.rsvpMode || 'ask',
        inviteCode: newInviteCode(),
        members: [{ user: req.user._id, joinedAt: new Date() }],
        ...demoFields(req.user),
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  await ensureOccurrence(group.toObject(), new Date(), { force: true });
  // Search alerts: not awaited, never throws into the request.
  void notifyAlertsForGroup(group.toObject());
  const { group: full } = await findGroup(String(group._id));
  res.status(201).json({ group: await serializeGroup(full, req.user) });
};

/** GET /api/groups/mine — the Stammspiele I belong to, each with its next game. */
export const getMyGroups = async (req, res) => {
  const groups = await Group.find({ 'members.user': req.user._id, active: true })
    .populate('organizer', 'name')
    .sort({ weekday: 1, startTime: 1 })
    .lean();
  const next = await upcomingByGroup(groups);
  const out = await Promise.all(
    groups.map(async (g) => {
      const s = await serializeGroup(g, req.user, { withEvents: false });
      const upcoming = next.get(String(g._id));
      s.upcoming = upcoming ? serializeEvent(upcoming, { viewer: req.user, detail: false }) : null;
      // When no game is open (none yet, or this week's was called off), say when
      // the next one opens. The home page shows it in the week strip.
      if (!upcoming || upcoming.status === 'cancelled') {
        const occ = nextOccurrence(g, new Date());
        if (occ) s.nextPlanned = { startAt: occ.startAt, opensAt: new Date(occ.startAt.getTime() - g.openDaysBefore * D) };
      }
      return s;
    })
  );
  res.json({ groups: out });
};

/** GET /api/groups?city=&sport=&near=lng,lat&radiusKm= — public Stammspiele, each with its next game. */
export const listGroups = async (req, res) => {
  const q = req.validated.query;
  const filter = { active: true, visibility: 'public' };
  if (q.sport) filter.sport = q.sport;
  if (q.city) {
    const key = cityKey(q.city);
    if (key) filter['location.cityKey'] = { $regex: `^${escapeRegex(key)}` };
  } else if (q.near) {
    filter['location.point'] = { $geoWithin: { $centerSphere: [[q.near.lng, q.near.lat], (q.radiusKm ?? 25) / 6378.1] } };
  }
  const groups = await Group.find(filter).populate('organizer', 'name').sort({ weekday: 1, startTime: 1 }).limit(q.limit).lean();
  const next = await upcomingByGroup(groups);
  const out = await Promise.all(
    groups.map(async (g) => {
      const s = await serializeGroup(g, req.user, { withEvents: false });
      const upcoming = next.get(String(g._id));
      s.upcoming = upcoming ? serializeEvent(upcoming, { viewer: req.user, detail: false }) : null;
      return s;
    })
  );
  res.json({ groups: out });
};

/** GET /api/groups/:key — by id (public or members) or by invite code (anyone with the link). */
export const getGroup = async (req, res) => {
  const { group, viaCode } = await findGroup(req.params.key);
  if (!group) return notFound(res);
  const me = membership(group, req.user);
  if (!viaCode && group.visibility !== 'public' && !me.isMember && !me.isHost) return notFound(res);
  res.json({ group: await serializeGroup(group, req.user, { viaCode }) });
};

/**
 * Changes for the open game when the host chose "auch für den offenen Termin".
 * Returns { error } (status 409) or { up, ev, timeChanged, placeChanged } or null.
 */
async function planUpcomingChange(group, set, now) {
  const up = await ConnectEvent.findOne({ group: group._id, status: { $in: ACTIVE }, startAt: { $gt: now } }).lean();
  if (!up) return null;
  const g = { ...group, ...set };
  const max = g.maxParticipants;
  if (up.participants.length > max) {
    return { error: 'Für den offenen Termin haben schon mehr Leute zugesagt als das neue Maximum. Wähle „Nur ab nächster Woche“ oder ein höheres Maximum.' };
  }
  const ev = {
    title: g.name,
    sport: g.sport,
    description: g.description || '',
    bring: g.bring || '',
    level: g.level,
    visibility: g.visibility,
    timezone: g.timezone,
    maxParticipants: max,
    minPlayers: Math.min(g.minPlayers, max),
    status: up.participants.length >= max ? 'full' : 'open',
  };
  if (set.location) ev.location = set.location;

  let start = new Date(up.startAt);
  const timing = ['weekday', 'startTime', 'durationMin', 'timezone'].some((k) => set[k] !== undefined && set[k] !== group[k]);
  if (timing) {
    // Same week, new slot.
    const oldKey = localDateKey(up.startAt, g.timezone);
    const newKey = addDays(oldKey, g.weekday - isoWeekday(oldKey));
    start = zonedTimeToUtc(newKey, g.startTime, g.timezone);
    if (start <= now) {
      return { error: 'Der neue Zeitpunkt läge diese Woche schon in der Vergangenheit. Wähle „Nur ab nächster Woche“.' };
    }
    ev.startAt = start;
    ev.endAt = new Date(start.getTime() + g.durationMin * 60 * 1000);
    ev.occurrenceKey = `${group._id}:${newKey}`;
  }
  if (timing || set.deadlineHours !== undefined) {
    ev.deadlineAt = new Date(Math.min(start.getTime(), Math.max(start.getTime() - g.deadlineHours * H, now.getTime() + H)));
  }
  const timeChanged =
    !!ev.startAt && (+ev.startAt !== +new Date(up.startAt) || +ev.endAt !== +new Date(up.endAt));
  const c = up.location?.point?.coordinates || [];
  const n = set.location?.point?.coordinates || [];
  const placeChanged =
    !!set.location &&
    (set.location.placeName !== up.location?.placeName || set.location.address !== up.location?.address || n[0] !== c[0] || n[1] !== c[1]);
  if (timeChanged || placeChanged) ev.changedAt = now;
  return { up, ev, timeChanged, placeChanged };
}

/**
 * PATCH /api/groups/:id — hosts. Applies to games that aren't open yet; with
 * `applyToUpcoming` also to the open game (participants are told about time/place changes).
 */
export const updateGroup = async (req, res) => {
  const group = await loadForHost(req, res);
  if (!group) return undefined;
  const b = req.validated.body;
  const set = {};
  for (const k of ['name', 'sport', 'description', 'bring', 'level', 'visibility', 'weekday', 'startTime', 'durationMin', 'timezone', 'maxParticipants', 'minPlayers', 'deadlineHours', 'openDaysBefore', 'rsvpMode']) {
    if (b[k] !== undefined) set[k] = b[k];
  }
  if (group.isDemo) set.visibility = 'unlisted';
  if (b.location) set.location = toLocationDoc(b.location);
  const max = set.maxParticipants ?? group.maxParticipants;
  if ((set.minPlayers ?? group.minPlayers) > max) set.minPlayers = max;

  const now = new Date();
  const change = b.applyToUpcoming ? await planUpcomingChange(group, set, now) : null;
  if (change?.error) return res.status(409).json({ message: change.error });

  await Group.updateOne({ _id: group._id }, { $set: set }, { runValidators: true });
  if (change) {
    const updated = await ConnectEvent.findByIdAndUpdate(change.up._id, { $set: change.ev }, { returnDocument: 'after', runValidators: true }).lean();
    await notifyChanged(updated, req.user._id, { timeChanged: change.timeChanged, placeChanged: change.placeChanged });
  }
  return reply(res, req, group._id, { appliedToUpcoming: !!change });
};

/** POST /api/groups/:id/skip — "Diese Woche aussetzen": calls off the next game. */
export const skipNext = async (req, res) => {
  const group = await loadForHost(req, res);
  if (!group) return undefined;
  const now = new Date();
  const upcoming = await ConnectEvent.findOne({ group: group._id, status: { $in: ACTIVE }, startAt: { $gt: now } }).lean();
  if (upcoming) {
    await Group.updateOne({ _id: group._id }, { $addToSet: { skipDates: localDateKey(upcoming.startAt, group.timezone) } });
    await cancelWithNotice(upcoming, 'Diese Woche ausgesetzt', req.user._id);
  } else {
    const occ = nextOccurrence(group, now);
    if (occ) await Group.updateOne({ _id: group._id }, { $addToSet: { skipDates: occ.dateKey } });
  }
  return reply(res, req, group._id);
};

/** POST /api/groups/:id/remind — nudge only those who haven't answered (at most every 6 h). */
export const remindNow = async (req, res) => {
  const group = await loadForHost(req, res);
  if (!group) return undefined;
  const now = new Date();
  const event = await ConnectEvent.findOneAndUpdate(
    {
      group: group._id,
      decision: 'open',
      status: { $in: ACTIVE },
      startAt: { $gt: now },
      $or: [{ manualNudgeAt: null }, { manualNudgeAt: { $lt: new Date(now - MANUAL_NUDGE_GAP_MS) } }],
    },
    { $set: { manualNudgeAt: now } },
    { returnDocument: 'after' }
  ).lean();
  if (!event) return res.status(409).json({ message: 'Gerade nicht möglich – du hast vor Kurzem schon erinnert oder der Termin ist entschieden.' });
  const sent = await nudge(event, group);
  return reply(res, req, group._id, { reminded: sent });
};

/** DELETE /api/groups/:id — end the Stammspiel; the next game is called off. */
export const endGroup = async (req, res) => {
  const group = await Group.findById(req.params.id).lean();
  if (!group) return notFound(res);
  if (String(group.organizer) !== String(req.user._id) && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Nur die Organisator:in kann das Stammspiel beenden' });
  }
  await Group.updateOne({ _id: group._id }, { $set: { active: false, endedAt: new Date() } });
  const upcoming = await ConnectEvent.findOne({ group: group._id, status: { $in: ACTIVE }, startAt: { $gt: new Date() } }).lean();
  const reason = req.validated.body.reason || 'Das Stammspiel wurde beendet';
  if (upcoming) await cancelWithNotice(upcoming, reason, req.user._id);
  return reply(res, req, group._id);
};
