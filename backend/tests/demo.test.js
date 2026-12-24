import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { api, eventPayload, insertEvent, makeUser } from './helpers.js';
import { ConnectEvent, Group, Notification, User } from '../models/index.js';
import { DEMO_TTL_MS } from '../services/demo.js';
import { DEMO_CAST, DEMO_EVENTS } from '../config/demoContent.js';
import { outbox } from '../services/mailer.js';
import { runJobs } from '../services/stammspiel.js';
import { setWeatherFetcher } from '../services/weather.js';

beforeEach(() => {
  process.env.DEMO_ENABLED = 'true';
  outbox.length = 0;
  setWeatherFetcher(async () => null);
});
afterEach(() => {
  delete process.env.DEMO_ENABLED;
});

async function visit() {
  const res = await api().post('/api/demo/session');
  expect(res.status).toBe(201);
  return { ...res.body, auth: { Authorization: `Bearer ${res.body.token}` } };
}
const discover = async () => (await api().get('/api/events?limit=50')).body.events;

describe('demo session', () => {
  it('signs in without any input and shows a filled start page', async () => {
    const demo = await visit();
    expect(demo.user).toMatchObject({ name: 'Demo Gast', isDemo: true, role: 'user' });

    const { groups } = (await api().get('/api/groups/mine').set(demo.auth)).body;
    expect(groups.map((g) => [g.name, g.isDemo, g.isOrganizer])).toEqual(
      expect.arrayContaining([['Basketball am Uni-Platz', true, false], ['Feierabendrunde', true, true]])
    );
    const asked = groups.find((g) => !g.isOrganizer).upcoming;
    expect(asked).toMatchObject({ myAnswer: null, participantCount: 4, isDemo: true });
    expect((await api().get('/api/notifications/unread-count').set(demo.auth)).body.unread).toBe(1);

    const answered = await api().post(`/api/events/${asked._id}/answer`).set(demo.auth).send({ answer: 'in' });
    expect(answered.body.event).toMatchObject({ myAnswer: 'in', participantCount: 5 });
  });

  it('visitors never see or change each other’s games', async () => {
    const a = await visit();
    const b = await visit();
    const [groupOfA] = (await api().get('/api/groups/mine').set(a.auth)).body.groups;
    expect((await api().get(`/api/groups/${groupOfA._id}`).set(b.auth)).status).toBe(404);
    expect((await api().post(`/api/groups/${groupOfA._id}/join`).set(b.auth).send({})).status).toBe(404);
    expect((await api().patch(`/api/groups/${groupOfA._id}`).set(b.auth).send({ name: 'Gekapert' })).status).toBe(403);
    expect(await discover()).toHaveLength(0);
  });

  it('never sends email, even when the visitor switches it on', async () => {
    const demo = await visit();
    await api().put('/api/users/me').set(demo.auth).send({ emailNotifications: true }).expect(200);
    const asked = (await api().get('/api/groups/mine').set(demo.auth)).body.groups.find((g) => !g.isOrganizer).upcoming;
    await api().post(`/api/events/${asked._id}/answer`).set(demo.auth).send({ answer: 'in' }).expect(200);
    await runJobs(new Date(new Date(asked.startAt).getTime() - 90 * 60 * 1000));
    expect(outbox).toHaveLength(0);
  });

  it('is off unless enabled', async () => {
    process.env.DEMO_ENABLED = 'false';
    expect((await api().post('/api/demo/session')).status).toBe(404);
  });
});

describe('demo and real accounts stay apart', () => {
  it('a demo account cannot reach real games, write to others or change the account', async () => {
    const real = await makeUser();
    const event = await insertEvent(real.user);
    const demo = await visit();
    const post = (path, body = {}) => api().post(path).set(demo.auth).send(body);

    const refused = [
      await post(`/api/events/${event._id}/join`),
      await post(`/api/events/${event._id}/waitlist`),
      await post(`/api/events/${event._id}/comments`, { text: 'Hallo zusammen' }),
      await post('/api/reports', { eventId: String(event._id), reason: 'spam' }),
      await post('/api/alerts', { city: 'Berlin' }),
      await post('/api/push/subscribe', { endpoint: 'https://push.example/x', keys: { p256dh: 'x', auth: 'y' } }),
      await api().put('/api/users/me/password').set(demo.auth).send({ currentPassword: 'x', newPassword: 'neues-passwort-1' }),
      await api().put('/api/users/me').set(demo.auth).send({ name: 'Böser Name' }),
    ];
    expect(refused.map((r) => r.status)).toEqual(refused.map(() => 403));
    expect((await ConnectEvent.findById(event._id).lean()).participants).toHaveLength(1);
    expect((await api().put('/api/users/me').set(demo.auth).send({ city: 'Mannheim' })).status).toBe(200);
  });

  it('what a demo account creates is never public, whatever it asks for', async () => {
    const demo = await visit();
    const made = await api().post('/api/events').set(demo.auth).send(eventPayload({ visibility: 'public' }));
    expect(made.status).toBe(201);
    expect(made.body.event).toMatchObject({ visibility: 'unlisted', isDemo: true });
    await api().patch(`/api/events/${made.body.event._id}`).set(demo.auth).send({ visibility: 'public', title: 'Neuer Titel' }).expect(200);
    const [own] = (await api().get('/api/groups/mine').set(demo.auth)).body.groups.filter((g) => g.isOrganizer);
    await api().patch(`/api/groups/${own._id}`).set(demo.auth).send({ visibility: 'public', applyToUpcoming: true }).expect(200);

    expect(await discover()).toHaveLength(0);
    expect((await api().get('/api/groups')).body.groups).toHaveLength(0);
  });

  it('a real account cannot join an example, also not by invite link', async () => {
    const real = await makeUser();
    await runJobs();
    const [example] = await discover();
    expect(example.isDemo).toBe(true);
    const res = await api().post(`/api/events/${example._id}/join`).set(real.auth);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Beispiel/);

    await visit();
    const sandbox = await Group.findOne({ isDemo: true }).lean();
    const quick = await api().post(`/api/groups/${sandbox.inviteCode}/quick-join`).send({ name: 'Nora Neu', email: 'nora@hobbook.test', ageConfirmed: true });
    expect(quick.status).toBe(403);
    expect(await User.countDocuments({ email: 'nora@hobbook.test' })).toBe(0);
  });
});

describe('demo jobs', () => {
  it('creates each public example once, renews it, and sends no email', async () => {
    await runJobs();
    await runJobs();
    const first = await discover();
    expect(first).toHaveLength(DEMO_EVENTS.length);
    expect(first.every((e) => e.isDemo)).toBe(true);

    const inTenDays = new Date(Date.now() + 10 * 24 * 3600 * 1000);
    await runJobs(inTenDays);
    expect(await ConnectEvent.countDocuments({ isDemo: true, startAt: { $gt: inTenDays } })).toBe(DEMO_EVENTS.length);
    expect(outbox).toHaveLength(0);
  });

  it('removes a visitor with everything of theirs after a day, and nothing else', async () => {
    const real = await makeUser();
    const realEvent = await insertEvent(real.user);
    await runJobs();
    const demo = await visit();
    const [example] = (await discover()).filter((e) => e.isDemo);
    await api().post(`/api/events/${example._id}/join`).set(demo.auth).expect(200);

    await runJobs(new Date(Date.now() + DEMO_TTL_MS + 60 * 1000));
    expect(await User.findById(demo.user._id)).toBeNull();
    expect(await Group.countDocuments({ isDemo: true })).toBe(0);
    expect(await Notification.countDocuments({ user: demo.user._id })).toBe(0);
    expect(await ConnectEvent.countDocuments({ $or: [{ participants: demo.user._id }, { 'responses.user': demo.user._id }] })).toBe(0);
    expect((await api().get('/api/auth/me').set(demo.auth)).status).toBe(401);
    expect(await ConnectEvent.exists({ _id: realEvent._id })).not.toBeNull();
    expect(await User.countDocuments({ isDemo: true })).toBe(DEMO_CAST.length);
  });

  it('switching the demo off removes all of it; metrics never count it', async () => {
    const admin = await makeUser({ role: 'admin' });
    await runJobs();
    await visit();
    const metrics = (await api().get('/api/admin/metrics').set(admin.auth)).body;
    expect(metrics).toMatchObject({ users: 1, activeGroups: 0 });

    process.env.DEMO_ENABLED = 'false';
    await runJobs();
    expect(await User.countDocuments({ isDemo: true })).toBe(0);
    expect(await ConnectEvent.countDocuments({ isDemo: true })).toBe(0);
  });
});
