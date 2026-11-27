import { describe, it, expect, beforeEach } from 'vitest';
import { api, makeUser } from './helpers.js';
import { ConnectEvent } from '../models/index.js';
import { outbox } from '../services/mailer.js';
import { setWeatherFetcher } from '../services/weather.js';

const D = 24 * 3600 * 1000;
const location = { placeName: 'Uni-Platz', address: 'Gottlieb-Daimler-Str. 1', city: 'Kaiserslautern', countryCode: 'DE', lat: 49.4245, lng: 7.7529 };

function weekdayIn(days) {
  const local = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', weekday: 'short' }).format(new Date(Date.now() + days * D));
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(local) + 1;
}

const groupPayload = (over = {}) => ({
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
  openDaysBefore: 2,
  ...over,
});

/** A Stammspiel between two games: the game created with it is over. */
async function groupBetweenGames(org, over) {
  const res = await api().post('/api/groups').set(org.auth).send(groupPayload(over));
  expect(res.status).toBe(201);
  await ConnectEvent.deleteMany({ group: res.body.group._id });
  return res.body.group;
}

const list = (query = '') => api().get(`/api/events?planned=true${query}`);

beforeEach(() => {
  outbox.length = 0;
  setWeatherFetcher(async () => null);
});

describe('planned games of weekly Stammspiele in discovery', () => {
  it('lists the next planned game when no game is open, only when asked for', async () => {
    const org = await makeUser({ name: 'Olga Organisatorin' });
    const group = await groupBetweenGames(org);

    expect((await api().get('/api/events')).body.events).toHaveLength(0);

    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    const [e] = res.body.events;
    expect(e).toMatchObject({
      _id: `plan-${group._id}`,
      planned: true,
      title: 'Basketball am Uni-Platz',
      sport: 'basketball',
      status: 'open',
      joined: false,
      participantCount: 0,
      organizer: { displayName: 'Olga O.' },
    });
    expect(e.series).toMatchObject({ _id: group._id, weekday: groupPayload().weekday, memberCount: 1, isMember: false });
    expect(e.location).toMatchObject({ city: 'Kaiserslautern', lat: 49.4245, lng: 7.7529 });
    // In the future, on the right weekday, and answers open two days before.
    const start = new Date(e.startAt).getTime();
    expect(start).toBeGreaterThan(Date.now());
    expect(start).toBeLessThan(Date.now() + 8 * D);
    expect(new Date(e.opensAt).getTime()).toBe(start - 2 * D);
    // No private data
    expect(JSON.stringify(e)).not.toContain('@');
    expect(JSON.stringify(e)).not.toContain('inviteCode');
  });

  it('is not shown twice: an existing game represents the Stammspiel', async () => {
    const org = await makeUser();
    const res = await api().post('/api/groups').set(org.auth).send(groupPayload());
    expect(res.status).toBe(201);
    const events = (await list()).body.events;
    expect(events).toHaveLength(1);
    expect(events[0].planned).toBeUndefined();
    expect(events[0].series._id).toBe(res.body.group._id);
  });

  it('a called-off game this week does not come back as planned', async () => {
    const org = await makeUser();
    const res = await api().post('/api/groups').set(org.auth).send(groupPayload());
    await ConnectEvent.updateMany({ group: res.body.group._id }, { $set: { status: 'cancelled' } });
    expect((await list()).body.events).toHaveLength(0);
  });

  it('follows the same filters as events', async () => {
    const org = await makeUser();
    await groupBetweenGames(org);
    const count = async (q) => (await list(q)).body.events.length;

    expect(await count('&city=Kaisers')).toBe(1);
    expect(await count('&city=Mannheim')).toBe(0);
    expect(await count('&sport=basketball')).toBe(1);
    expect(await count('&sport=football')).toBe(0);
    expect(await count('&q=uni-platz')).toBe(1);
    expect(await count('&q=volkspark')).toBe(0);
    expect(await count('&bbox=7.7,49.4,7.8,49.5')).toBe(1);
    expect(await count('&bbox=8.4,49.4,8.5,49.5')).toBe(0);
    expect(await count('&near=7.75,49.42&radiusKm=5')).toBe(1);
    expect(await count('&near=8.47,49.49&radiusKm=5')).toBe(0);
    // Date range: the game is about three days away
    expect(await count(`&to=${new Date(Date.now() + D).toISOString()}`)).toBe(0);
    expect(await count(`&to=${new Date(Date.now() + 8 * D).toISOString()}`)).toBe(1);
    // Paging: planned games only on the first page
    expect(await count('&page=2')).toBe(0);
  });

  it('leaves out unlisted and ended Stammspiele, and marks members', async () => {
    const org = await makeUser();
    const member = await makeUser();
    await groupBetweenGames(org, { name: 'Privat', visibility: 'unlisted' });
    const ended = await groupBetweenGames(org, { name: 'Vorbei' });
    expect((await api().delete(`/api/groups/${ended._id}`).set(org.auth).send({})).status).toBe(200);
    const open = await groupBetweenGames(org, { name: 'Offen' });
    expect((await api().post(`/api/groups/${open._id}/join`).set(member.auth)).status).toBe(200);
    await ConnectEvent.deleteMany({ group: open._id });

    const events = (await list().set(member.auth)).body.events;
    expect(events.map((e) => e.title)).toEqual(['Offen']);
    expect(events[0].series).toMatchObject({ isMember: true, memberCount: 2 });
    expect((await list().set(org.auth)).body.events[0]).toMatchObject({ isOrganizer: true, isHost: true });
  });

  it('a planned game is not an event: it cannot be opened, joined or saved', async () => {
    const org = await makeUser();
    const player = await makeUser();
    const group = await groupBetweenGames(org);
    const id = `plan-${group._id}`;
    expect((await api().get(`/api/events/${id}`)).status).toBe(404);
    expect((await api().post(`/api/events/${id}/join`).set(player.auth)).status).toBe(404);
    expect((await api().post(`/api/events/${id}/save`).set(player.auth)).status).toBe(404);
  });
});
