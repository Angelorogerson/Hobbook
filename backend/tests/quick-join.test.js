import { describe, it, expect, beforeEach } from 'vitest';
import { api, makeUser } from './helpers.js';
import { Group, Notification, User } from '../models/index.js';
import { outbox } from '../services/mailer.js';
import { setWeatherFetcher } from '../services/weather.js';
import { safeNext } from '../services/loginLink.js';

const D = 24 * 3600 * 1000;
const location = { placeName: 'Uni-Platz', address: 'Gottlieb-Daimler-Str. 1', city: 'Kaiserslautern', countryCode: 'DE', lat: 49.4245, lng: 7.7529 };

function weekdayIn(days) {
  const local = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', weekday: 'short' }).format(new Date(Date.now() + days * D));
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(local) + 1;
}

async function makeGroup(org, over = {}) {
  const res = await api()
    .post('/api/groups')
    .set(org.auth)
    .send({
      name: 'Basketball am Uni-Platz',
      sport: 'basketball',
      location,
      weekday: weekdayIn(3),
      startTime: '19:00',
      durationMin: 120,
      timezone: 'Europe/Berlin',
      maxParticipants: 10,
      minPlayers: 4,
      deadlineHours: 3,
      openDaysBefore: 5,
      ...over,
    });
  expect(res.status).toBe(201);
  return res.body.group;
}

const quick = (key, body) => api().post(`/api/groups/${key}/quick-join`).send(body);
const person = (over = {}) => ({ name: 'Nora Neu', email: `nora-${Date.now()}-${Math.random().toString(36).slice(2)}@hobbook.test`, ageConfirmed: true, ...over });
const linkFrom = (to, pattern) => {
  const mail = [...outbox].reverse().find((m) => m.to === to && pattern.test(m.text));
  return mail ? mail.text.match(pattern)[1] : null;
};
const settle = () => new Promise((r) => setTimeout(r, 50));

beforeEach(() => {
  outbox.length = 0;
  setWeatherFetcher(async () => null);
});

describe('joining a Stammspiel with name and email only', () => {
  it('creates an account without a password, makes the person a member and signs them in', async () => {
    const org = await makeUser();
    const group = await makeGroup(org);
    const body = person();

    const res = await quick(group.inviteCode, body);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('joined');
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({ name: 'Nora Neu', email: body.email, role: 'user', hasPassword: false, emailVerified: false });
    expect(res.body.group).toMatchObject({ _id: group._id, isMember: true, memberCount: 2 });

    // The session works, and the profile is prefilled from the Stammspiel.
    const me = await api().get('/api/auth/me').set({ Authorization: `Bearer ${res.body.token}` });
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ city: 'Kaiserslautern', sports: ['basketball'], hasPassword: false });

    const stored = await User.findOne({ email: body.email });
    expect(stored.ageConfirmedAt).toBeInstanceOf(Date);
    expect(stored.passwordSet).toBe(false);

    // The organizer is told; the newcomer gets the confirmation email.
    expect(await Notification.countDocuments({ user: org.user._id, type: 'joined_group' })).toBe(1);
    await settle();
    expect(linkFrom(body.email, /E-Mail-Adresse bestätigen: (\S+)/)).toBeTruthy();
  });

  it('works with the id as well as the invite code, and refuses invalid input', async () => {
    const org = await makeUser();
    const group = await makeGroup(org);
    expect((await quick(group._id, person())).status).toBe(201);
    expect((await quick(group.inviteCode, person({ ageConfirmed: false }))).status).toBe(400);
    expect((await quick(group.inviteCode, person({ email: 'kein-at' }))).status).toBe(400);
    expect((await quick(group.inviteCode, person({ email: { $gt: '' } }))).status).toBe(400);
    expect((await quick(group.inviteCode, person({ name: 'A' }))).status).toBe(400);
    expect((await quick('gibtsnicht', person())).status).toBe(404);
  });

  it('cannot set a role and cannot join an ended Stammspiel', async () => {
    const org = await makeUser();
    const group = await makeGroup(org);
    const res = await quick(group.inviteCode, person({ role: 'admin' }));
    expect(res.body.user.role).toBe('user');

    expect((await api().delete(`/api/groups/${group._id}`).set(org.auth).send({})).status).toBe(200);
    const before = await User.countDocuments();
    expect((await quick(group.inviteCode, person())).status).toBe(409);
    expect(await User.countDocuments()).toBe(before);
  });

  it('a known address is never signed in or added: its owner gets a link that finishes the join', async () => {
    const org = await makeUser();
    const known = await makeUser({ name: 'Paul Spieler' });
    const group = await makeGroup(org);

    const res = await quick(group.inviteCode, person({ email: known.user.email.toUpperCase(), name: 'Jemand Anderes' }));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('check_email');
    expect(res.body.token).toBeUndefined();
    expect(res.body.user).toBeUndefined();
    // Not a member yet, name unchanged
    expect((await Group.findById(group._id).lean()).members).toHaveLength(1);
    expect((await User.findById(known.user._id)).name).toBe('Paul Spieler');

    await settle();
    const link = linkFrom(known.user.email, /Jetzt anmelden: (\S+)/);
    expect(link).toBeTruthy();
    const url = new URL(link);
    expect(url.searchParams.get('weiter')).toBe(`/s/${group.inviteCode}`);
    const token = url.pathname.split('/').pop();

    const used = await api().post('/api/auth/link/consume').send({ token });
    expect(used.status).toBe(200);
    expect(used.body.user._id).toBe(String(known.user._id));
    const joined = await api().post(`/api/groups/${group._id}/join`).set({ Authorization: `Bearer ${used.body.token}` });
    expect(joined.status).toBe(200);
    expect(joined.body.group.isMember).toBe(true);
  });

  it('a blocked account gets no link', async () => {
    const org = await makeUser();
    const blocked = await makeUser();
    await User.updateOne({ _id: blocked.user._id }, { $set: { isActive: false } });
    const group = await makeGroup(org);
    const res = await quick(group.inviteCode, person({ email: blocked.user.email }));
    expect(res.status).toBe(200);
    await settle();
    expect(outbox.filter((m) => m.to === blocked.user.email)).toHaveLength(0);
  });
});

describe('sign-in by email link', () => {
  it('answers the same for known and unknown addresses and mails only the known one', async () => {
    const u = await makeUser();
    const a = await api().post('/api/auth/link').send({ email: u.user.email });
    const b = await api().post('/api/auth/link').send({ email: 'niemand@hobbook.test' });
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body).toEqual(b.body);
    await settle();
    expect(outbox.filter((m) => /Jetzt anmelden: /.test(m.text)).map((m) => m.to)).toEqual([u.user.email]);
  });

  it('the link signs in once, confirms the address, and expires', async () => {
    const u = await makeUser();
    await api().post('/api/auth/link').send({ email: u.user.email, next: '/meine-events' });
    await settle();
    const url = new URL(linkFrom(u.user.email, /Jetzt anmelden: (\S+)/));
    expect(url.pathname).toMatch(/^\/anmelden\/[a-f0-9]{64}$/);
    expect(url.searchParams.get('weiter')).toBe('/meine-events');
    const token = url.pathname.split('/').pop();

    const first = await api().post('/api/auth/link/consume').send({ token });
    expect(first.status).toBe(200);
    expect(first.body.user).toMatchObject({ email: u.user.email, emailVerified: true, hasPassword: false });
    expect((await api().get('/api/auth/me').set({ Authorization: `Bearer ${first.body.token}` })).status).toBe(200);

    expect((await api().post('/api/auth/link/consume').send({ token })).status).toBe(400);

    // Expired link
    await api().post('/api/auth/link').send({ email: u.user.email });
    await settle();
    const token2 = new URL(linkFrom(u.user.email, /Jetzt anmelden: (\S+)/)).pathname.split('/').pop();
    await User.updateOne({ _id: u.user._id }, { $set: { loginTokenExpires: new Date(Date.now() - 1000) } });
    expect((await api().post('/api/auth/link/consume').send({ token: token2 })).status).toBe(400);
    expect((await api().post('/api/auth/link/consume').send({ token: { $gt: '' } })).status).toBe(400);
  });

  it('never puts a foreign address into the link', async () => {
    expect(safeNext('/s/abc')).toBe('/s/abc');
    for (const bad of ['//evil.example', 'https://evil.example', 'javascript:alert(1)', '/a b', '/a\\b', '', undefined, 5, `/${'x'.repeat(300)}`]) {
      expect(safeNext(bad)).toBe('');
    }
    const u = await makeUser();
    await api().post('/api/auth/link').send({ email: u.user.email, next: '//evil.example/x' });
    await settle();
    expect(new URL(linkFrom(u.user.email, /Jetzt anmelden: (\S+)/)).search).toBe('');
  });

  it('an account without a password gets one through the reset link and then reports hasPassword', async () => {
    const org = await makeUser();
    const group = await makeGroup(org);
    const body = person();
    await quick(group.inviteCode, body);

    // The unknown random password cannot be guessed, an empty-ish login fails
    expect((await api().post('/api/auth/login').send({ email: body.email, password: 'irgendwas-123' })).status).toBe(401);

    await api().post('/api/auth/forgot').send({ email: body.email });
    await settle();
    const token = linkFrom(body.email, /Neues Passwort festlegen: (\S+)/).split('/').pop();
    const reset = await api().post('/api/auth/reset').send({ token, password: 'mein-neues-passwort-1' });
    expect(reset.status).toBe(200);
    expect(reset.body.user.hasPassword).toBe(true);
    expect((await api().post('/api/auth/login').send({ email: body.email, password: 'mein-neues-passwort-1' })).status).toBe(200);
  });
});

describe('deleting an account that has no password', () => {
  it('confirms with the email address instead; a password account still needs its password', async () => {
    const org = await makeUser({ password: 'org-password-1' });
    const group = await makeGroup(org);
    const body = person();
    const joined = await quick(group.inviteCode, body);
    const auth = { Authorization: `Bearer ${joined.body.token}` };

    expect((await api().delete('/api/users/me').set(auth).send({})).status).toBe(400);
    expect((await api().delete('/api/users/me').set(auth).send({ password: 'egal-12345' })).status).toBe(400);
    expect((await api().delete('/api/users/me').set(auth).send({ confirmEmail: 'falsch@hobbook.test' })).status).toBe(400);
    expect(await User.findOne({ email: body.email })).not.toBeNull();

    expect((await api().delete('/api/users/me').set(auth).send({ confirmEmail: body.email.toUpperCase() })).status).toBe(200);
    expect(await User.findOne({ email: body.email })).toBeNull();
    expect((await Group.findById(group._id).lean()).members).toHaveLength(1);

    // An account with a password cannot be deleted with the email address alone.
    expect((await api().delete('/api/users/me').set(org.auth).send({ confirmEmail: org.user.email })).status).toBe(400);
    expect(await User.findById(org.user._id)).not.toBeNull();
  });
});
