import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { api, makeUser, eventPayload } from './helpers.js';
import { ConnectEvent, Group, User } from '../models/index.js';
import { createApp } from '../app.js';
import { outbox } from '../services/mailer.js';
import { setWeatherFetcher } from '../services/weather.js';

// Regression tests for the findings of the security review (2026-12-24).

const D = 24 * 3600 * 1000;
const location = { placeName: 'Uni-Platz', address: 'Gottlieb-Daimler-Str. 1', city: 'Kaiserslautern', countryCode: 'DE', lat: 49.4245, lng: 7.7529 };
const weekdayIn = (days) => {
  const local = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', weekday: 'short' }).format(new Date(Date.now() + days * D));
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(local) + 1;
};

async function makeGroup(org, over = {}) {
  const res = await api().post('/api/groups').set(org.auth).send({
    name: 'Basketball am Uni-Platz',
    sport: 'basketball',
    location,
    weekday: weekdayIn(3),
    startTime: '19:00',
    durationMin: 120,
    maxParticipants: 10,
    minPlayers: 4,
    ...over,
  });
  expect(res.status).toBe(201);
  return res.body.group;
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const me = (token) => api().get('/api/auth/me').set(bearer(token));
const settle = () => new Promise((r) => setTimeout(r, 50));
const quickJoin = (key, email) => api().post(`/api/groups/${key}/quick-join`).send({ name: 'Nora Neu', email, ageConfirmed: true });

/** Request a sign-in link for the address and open it, like the owner of the mailbox would. */
async function signInByLink(email) {
  await api().post('/api/auth/link').send({ email });
  await settle();
  const mail = [...outbox].reverse().find((m) => m.to === email && /Jetzt anmelden: /.test(m.text));
  const token = new URL(mail.text.match(/Jetzt anmelden: (\S+)/)[1]).pathname.split('/').pop();
  const res = await api().post('/api/auth/link/consume').send({ token });
  expect(res.status).toBe(200);
  return res.body;
}

beforeEach(() => {
  outbox.length = 0;
  setWeatherFetcher(async () => null);
});

describe('blocked members', () => {
  it('cannot get into a game through the waiting list', async () => {
    const org = await makeUser();
    const blocked = await makeUser();
    const group = await makeGroup(org);
    const game = await ConnectEvent.findOne({ group: group._id }).lean();
    await Group.updateOne({ _id: group._id }, { $push: { blocked: blocked.user._id } });

    for (const path of ['join', 'waitlist']) {
      expect((await api().post(`/api/events/${game._id}/${path}`).set(blocked.auth)).status).toBe(403);
    }
    const stored = await ConnectEvent.findById(game._id).lean();
    expect([...stored.participants, ...stored.waitlist].map(String)).not.toContain(String(blocked.user._id));
  });
});

describe('unlisted Stammspiele', () => {
  it('can only be joined with the invite code, not with the id alone', async () => {
    const org = await makeUser();
    const stranger = await makeUser();
    const group = await makeGroup(org, { visibility: 'unlisted' });
    const join = (body) => api().post(`/api/groups/${group._id}/join`).set(stranger.auth).send(body);

    const without = await join({});
    expect(without.status).toBe(404);
    expect(JSON.stringify(without.body)).not.toContain(group.inviteCode);
    expect((await join({ code: 'falsch123' })).status).toBe(404);
    expect((await join({ code: { $ne: '' } })).status).toBe(400);
    expect((await quickJoin(group._id, 'fremd@hobbook.test')).status).toBe(404);
    expect((await Group.findById(group._id).lean()).members).toHaveLength(1);

    const withCode = await join({ code: group.inviteCode });
    expect(withCode.status).toBe(200);
    expect(withCode.body.group.isMember).toBe(true);
  });
});

describe('accounts created with somebody else’s address', () => {
  it('quick-join: the first sign-in by email link ends every earlier session', async () => {
    const email = 'opfer@hobbook.test';
    const group = await makeGroup(await makeUser());
    const first = await quickJoin(group.inviteCode, email);
    expect(first.status).toBe(201);
    await User.updateOne(
      { email },
      { $set: { calendarKey: 'k'.repeat(32), pushSubscriptions: [{ endpoint: 'https://push.example/x', keys: {} }] } }
    );

    const owner = await signInByLink(email);
    expect((await me(first.body.token)).status).toBe(401);
    expect((await me(owner.token)).status).toBe(200);
    // Other footholds are gone as well.
    const stored = await User.findOne({ email }).select('+calendarKey +pushSubscriptions').lean();
    expect(stored.calendarKey).toBeUndefined();
    expect(stored.pushSubscriptions).toEqual([]);

    // Once confirmed, further links leave other devices signed in.
    await signInByLink(email);
    expect((await me(owner.token)).status).toBe(200);
  });

  it('registration: a password chosen before the address was confirmed stops working', async () => {
    const body = { name: 'Angreifer X', email: 'opfer2@hobbook.test', password: 'angreifer-passwort', ageConfirmed: true };
    const first = await api().post('/api/auth/register').send(body);
    expect(first.status).toBe(201);

    const owner = await signInByLink(body.email);
    expect(owner.user).toMatchObject({ emailVerified: true, hasPassword: false });
    expect((await me(first.body.token)).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email: body.email, password: body.password })).status).toBe(401);
  });

  it('an unconfirmed quick-join account can play in its own Stammspiel only', async () => {
    const org = await makeUser();
    const own = await makeGroup(org);
    const other = await makeGroup(org, { name: 'Anderes Stammspiel' });
    const ownGame = await ConnectEvent.findOne({ group: own._id }).lean();
    const otherGame = await ConnectEvent.findOne({ group: other._id }).lean();
    const joined = await quickJoin(own.inviteCode, 'nora-neu@hobbook.test');
    const as = (req) => req.set(bearer(joined.body.token));

    expect((await as(api().post(`/api/events/${ownGame._id}/answer`)).send({ answer: 'in' })).status).toBe(200);
    const denied = [
      await as(api().post('/api/events')).send(eventPayload()),
      await as(api().post(`/api/groups/${other._id}/join`)),
      await as(api().post(`/api/events/${otherGame._id}/join`)),
      await as(api().post(`/api/events/${otherGame._id}/waitlist`)),
      await as(api().post(`/api/events/${otherGame._id}/answer`)).send({ answer: 'in' }),
    ];
    expect(denied.map((r) => r.status)).toEqual([403, 403, 403, 403, 403]);
    expect(denied[0].body.message).toMatch(/E-Mail-Adresse/);

    await User.updateOne({ email: 'nora-neu@hobbook.test' }, { $set: { emailVerifiedAt: new Date() } });
    expect((await as(api().post(`/api/groups/${other._id}/join`))).status).toBe(200);
  });
});

describe('rate limits behind a proxy', () => {
  const saved = process.env.TRUST_PROXY;
  afterEach(() => {
    if (saved === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = saved;
  });

  it('TRUST_PROXY=1 uses the visitor’s address, not the proxy’s', async () => {
    process.env.TRUST_PROXY = '1';
    const probe = express();
    probe.set('trust proxy', createApp().get('trust proxy'));
    probe.get('/ip', (req, res) => res.json({ ip: req.ip }));
    // Visitors can add entries on the left; only the one the proxy appended counts.
    const res = await request(probe).get('/ip').set('X-Forwarded-For', '198.51.100.9, 203.0.113.7');
    expect(res.body.ip).toBe('203.0.113.7');
  });
});
