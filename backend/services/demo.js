import crypto from 'node:crypto';
import { ConnectEvent, Group, Notification, User } from '../models/index.js';
import { DEMO_CAST, DEMO_EVENTS, DEMO_GROUPS, DEMO_PROFILE } from '../config/demoContent.js';
import { addDays, isoWeekday, localDateKey } from '../utils/time.js';
import { cityKey } from '../utils/text.js';
import { ensureOccurrence, newInviteCode, nextOccurrence } from './stammspiel.js';

// "Demo ansehen": everybody who tries the demo gets an account of their own with
// private copies of two Stammspiele, deleted after a day. Public examples in
// discovery are shared and renewed by the jobs. Everything made up carries
// `isDemo`; middleware/demo.js keeps demo and real accounts apart.

const H = 3600 * 1000;
export const DEMO_TTL_MS = 24 * H;
const MAX_VISITORS = 300;
const KEEP_PAST_MS = 7 * 24 * H;
const TIME_ZONE = 'Europe/Berlin';
const MAIL_DOMAIN = 'demo.hobbook.invalid'; // ".invalid" can never receive email

/** On in production unless DEMO_ENABLED=false; elsewhere only with DEMO_ENABLED=true. */
export const demoEnabled = () =>
  process.env.DEMO_ENABLED ? process.env.DEMO_ENABLED === 'true' : process.env.NODE_ENV === 'production';

const locationDoc = (p) => ({
  placeName: p.placeName,
  address: p.address,
  city: p.city,
  cityKey: cityKey(p.city),
  countryCode: p.countryCode,
  point: { type: 'Point', coordinates: [p.lng, p.lat] },
});

/** The made-up people. No usable password, unreachable address. */
async function ensureCast() {
  const emails = DEMO_CAST.map((_, i) => `person-${i + 1}@${MAIL_DOMAIN}`);
  await User.bulkWrite(
    DEMO_CAST.map((name, i) => ({
      updateOne: {
        filter: { email: emails[i] },
        update: {
          $setOnInsert: {
            name,
            password: `!${crypto.randomBytes(16).toString('hex')}`,
            passwordSet: false,
            isDemo: true,
            emailNotifications: false,
            emailVerifiedAt: new Date(),
          },
        },
        upsert: true,
      },
    })),
    { ordered: false }
  );
  const users = await User.find({ email: { $in: emails } }).select('_id email').lean();
  return emails.map((e) => users.find((u) => u.email === e)._id);
}

/** Public examples: one upcoming game per template. Safe to run again and again. */
export async function ensureDemoEvents(now = new Date()) {
  const cast = await ensureCast();
  let created = 0;
  for (const t of DEMO_EVENTS) {
    const occ = nextOccurrence({ ...t, timezone: TIME_ZONE }, now);
    const people = t.going.map((i) => cast[i]);
    // The unique occurrenceKey makes sure two runs at once create it only once.
    const r = await ConnectEvent.updateOne(
      { occurrenceKey: `demo:${t.key}:${occ.dateKey}` },
      {
        $setOnInsert: {
          creator: people[0],
          participants: people,
          title: t.title,
          sport: t.sport,
          description: t.description,
          bring: t.bring || '',
          location: locationDoc(t.place),
          startAt: occ.startAt,
          endAt: occ.endAt,
          timezone: TIME_ZONE,
          maxParticipants: t.maxParticipants,
          level: t.level,
          visibility: 'public',
          status: 'open',
          isDemo: true,
          expiresAt: new Date(occ.endAt.getTime() + KEEP_PAST_MS),
        },
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
    created += r.upsertedCount;
  }
  return created;
}

/** One private Stammspiel with its open game, as described in config/demoContent.js. */
async function createSandboxGroup(t, visitor, cast, now) {
  const people = t.people.map((i) => cast[i]);
  const going = t.going.map((i) => cast[i]);
  const isOrganizer = t.me === 'organizer';
  const organizer = isOrganizer ? visitor._id : people[0];
  const group = await Group.create({
    name: t.name,
    sport: t.sport,
    description: t.description,
    bring: t.bring || '',
    location: locationDoc(t.place),
    organizer,
    weekday: isoWeekday(addDays(localDateKey(now, TIME_ZONE), t.inDays)),
    startTime: t.startTime,
    durationMin: t.durationMin,
    timezone: TIME_ZONE,
    maxParticipants: t.maxParticipants,
    minPlayers: t.minPlayers,
    openDaysBefore: 6,
    visibility: 'unlisted',
    inviteCode: newInviteCode(),
    members: [visitor._id, ...people].map((user) => ({ user, joinedAt: now })),
    isDemo: true,
    expiresAt: visitor.expiresAt,
  });
  const game = await ensureOccurrence(group.toObject(), now, { force: true });
  const participants = isOrganizer ? [visitor._id, ...going] : going;
  await ConnectEvent.updateOne(
    { _id: game._id },
    {
      $set: {
        participants,
        responses: participants.map((user) => ({ user, answer: 'in', at: now, late: false })),
        invitedAt: now, // the visitor finds the question on the start page, no invites go out
      },
    }
  );
  return { group, game };
}

/** @returns {Promise<object|null>} the new account, or null when too many demos are open */
export async function createDemoVisitor(now = new Date()) {
  if ((await User.countDocuments({ isDemo: true, expiresAt: { $gt: now } })) >= MAX_VISITORS) return null;
  const cast = await ensureCast();
  const visitor = await User.create({
    ...DEMO_PROFILE,
    email: `gast-${crypto.randomBytes(12).toString('hex')}@${MAIL_DOMAIN}`,
    password: crypto.randomBytes(24).toString('hex'),
    passwordSet: false,
    emailVerifiedAt: now,
    emailNotifications: false,
    isDemo: true,
    expiresAt: new Date(now.getTime() + DEMO_TTL_MS),
  });
  for (const t of DEMO_GROUPS) {
    const { group, game } = await createSandboxGroup(t, visitor, cast, now);
    if (t.me === 'asked') {
      await Notification.create({
        user: visitor._id,
        type: 'invite',
        title: `${group.name}: Bist du dabei?`,
        body: `Bisher ${t.going.length} Zusagen, ab ${t.minPlayers} findet's statt.`,
        link: `/events/${game._id}`,
        event: game._id,
        group: group._id,
      });
    }
  }
  return visitor;
}

/** Delete demo accounts and everything of theirs once their day is over. */
export async function cleanUpDemo(now = new Date(), { everything = false } = {}) {
  const expired = everything ? { isDemo: true } : { isDemo: true, expiresAt: { $lte: now } };
  const ids = (await User.find(expired).select('_id').lean()).map((u) => u._id);
  await Promise.all([ConnectEvent.deleteMany(expired), Group.deleteMany(expired)]);
  if (ids.length) {
    await ConnectEvent.updateMany(
      { isDemo: true, $or: [{ participants: { $in: ids } }, { waitlist: { $in: ids } }, { 'responses.user': { $in: ids } }] },
      [
        {
          $set: {
            participants: { $filter: { input: '$participants', cond: { $not: [{ $in: ['$$this', ids] }] } } },
            waitlist: { $filter: { input: { $ifNull: ['$waitlist', []] }, cond: { $not: [{ $in: ['$$this', ids] }] } } },
            responses: { $filter: { input: { $ifNull: ['$responses', []] }, cond: { $not: [{ $in: ['$$this.user', ids] }] } } },
          },
        },
        { $set: { status: { $cond: [{ $eq: ['$status', 'full'] }, 'open', '$status'] } } },
      ]
    );
    await Notification.deleteMany({ user: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
  }
  return ids.length;
}

/** Job step: renew the examples and remove expired demos; removes all of it when the demo is off. */
export async function runDemoJobs(now = new Date()) {
  if (!demoEnabled()) return { created: 0, removed: await cleanUpDemo(now, { everything: true }) };
  const removed = await cleanUpDemo(now);
  // The seeded E2E database checks exact lists, so it goes without public examples.
  const created = process.env.NODE_ENV === 'e2e' ? 0 : await ensureDemoEvents(now);
  // Notices to the made-up people are never read.
  const cast = await User.find({ isDemo: true, expiresAt: null }).distinct('_id');
  await Notification.deleteMany({ user: { $in: cast } });
  return { created, removed };
}
