import { describe, it, expect, beforeEach, vi } from 'vitest';
import { api, makeUser } from './helpers.js';
import { Notification, User } from '../models/index.js';
import { outbox } from '../services/mailer.js';
import { notify, categoryOf } from '../services/notify.js';
import { sendDigests, DIGEST_GAP_MS } from '../services/digest.js';
import { sendPush } from '../services/push.js';

vi.mock('../services/push.js', async (importOriginal) => ({
  ...(await importOriginal()),
  sendPush: vi.fn(async () => 0),
}));

// 12:00 / 23:00 in Berlin (winter time, UTC+1)
const NOON = new Date('2099-01-15T11:00:00Z');
const NIGHT = new Date('2099-01-15T22:00:00Z');

const mailsTo = (u) => outbox.filter((m) => m.to === u.user.email);
const pushedTo = (u) => sendPush.mock.calls.filter(([ids]) => ids.map(String).includes(String(u.user._id)));
const setPrefs = (u, prefs) =>
  User.updateOne({ _id: u.user._id }, { $set: Object.fromEntries(Object.entries(prefs).map(([k, v]) => [`notifyPrefs.${k}`, v])) });

beforeEach(() => {
  outbox.length = 0;
  sendPush.mockClear();
});

describe('notification categories', () => {
  it('maps every type to one category', () => {
    expect(categoryOf('comment')).toBe('questions');
    expect(categoryOf('new_event')).toBe('newEvents');
    expect(categoryOf('joined_group')).toBe('newEvents');
    for (const t of ['invite', 'nudge', 'cancelled', 'changed', 'reminder', 'announcement']) expect(categoryOf(t)).toBe('games');
  });

  it('a switched-off category sends no email and no push, but keeps the in-app notice', async () => {
    const off = await makeUser();
    const on = await makeUser();
    await setPrefs(off, { newEvents: false, digest: false });
    await setPrefs(on, { digest: false });
    await notify({ users: [off.user._id, on.user._id], type: 'new_event', title: 'Neu in Berlin: Kick', link: '/events/x' });

    expect(await Notification.countDocuments({ user: off.user._id, type: 'new_event' })).toBe(1);
    expect(mailsTo(off)).toHaveLength(0);
    expect(mailsTo(on)).toHaveLength(1);
    expect(pushedTo(off)).toHaveLength(0);
    expect(pushedTo(on)).toHaveLength(1);
  });

  it('questions off: no email/push for comments; game notices still arrive', async () => {
    const u = await makeUser();
    await setPrefs(u, { questions: false, digest: false });
    await notify({ users: [u.user._id], type: 'comment', title: 'Neue Frage' });
    expect(mailsTo(u)).toHaveLength(0);
    expect(pushedTo(u)).toHaveLength(0);
    await notify({ users: [u.user._id], type: 'invite', title: 'Bist du dabei?' });
    expect(mailsTo(u)).toHaveLength(1);
    expect(pushedTo(u)).toHaveLength(1);
  });

  it('important notices are always delivered right away', async () => {
    const u = await makeUser();
    await setPrefs(u, { questions: false, newEvents: false, digest: true });
    await notify({ users: [u.user._id], type: 'comment', title: 'Wichtig', important: true });
    expect(mailsTo(u)).toHaveLength(1);
    expect(pushedTo(u)).toHaveLength(1);
    const n = await Notification.findOne({ user: u.user._id }).lean();
    expect(n.emailStatus).toBe('sent');
  });

  it('keeps the global email switch: off means no emails, push still goes', async () => {
    const u = await makeUser();
    await User.updateOne({ _id: u.user._id }, { $set: { emailNotifications: false } });
    await notify({ users: [u.user._id], type: 'cancelled', title: 'Abgesagt', important: true });
    expect(mailsTo(u)).toHaveLength(0);
    expect(pushedTo(u)).toHaveLength(1);
  });
});

describe('daily summary', () => {
  it('digest off: emails go out one by one as before', async () => {
    const u = await makeUser();
    await setPrefs(u, { digest: false });
    await notify({ users: [u.user._id], type: 'new_event', title: 'Neu: A' });
    expect(mailsTo(u)).toHaveLength(1);
    expect((await Notification.findOne({ user: u.user._id }).lean()).emailStatus).toBe('sent');
  });

  it('digest on: comment and new_event emails are queued, push goes right away, nudges are not held', async () => {
    const u = await makeUser();
    await notify({ users: [u.user._id], type: 'comment', title: 'Neue Frage zu „Kick“', link: '/events/a' });
    await notify({ users: [u.user._id], type: 'new_event', title: 'Neu in Berlin: Volleyball', link: '/events/b' });
    expect(mailsTo(u)).toHaveLength(0);
    expect(pushedTo(u)).toHaveLength(2);
    expect(await Notification.countDocuments({ user: u.user._id, emailStatus: 'queued' })).toBe(2);

    await notify({ users: [u.user._id], type: 'nudge', title: 'Bist du dabei?' });
    expect(mailsTo(u)).toHaveLength(1);
  });

  it('sends one summary with the items, marks them sent, and not again within 20 hours', async () => {
    const u = await makeUser();
    await notify({ users: [u.user._id], type: 'comment', title: 'Neue Frage zu „Kick“', body: 'Gibt es Bälle?', link: '/events/a' });
    await notify({ users: [u.user._id], type: 'new_event', title: 'Neu in Berlin: Volleyball', link: '/events/b' });

    expect(await sendDigests(NOON)).toBe(1);
    const mails = mailsTo(u);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toBe('2 Neuigkeiten bei Hobbook');
    expect(mails[0].text).toContain('Neue Frage zu „Kick“');
    expect(mails[0].text).toContain('Neu in Berlin: Volleyball');
    expect(mails[0].text).toMatch(/\/events\/a/);
    expect(mails[0].html).toContain('/events/b');
    expect(await Notification.countDocuments({ user: u.user._id, emailStatus: 'sent' })).toBe(2);
    expect((await User.findById(u.user._id).lean()).lastDigestAt.toISOString()).toBe(NOON.toISOString());

    // New item a few hours later: waits.
    await notify({ users: [u.user._id], type: 'new_event', title: 'Neu: Tischtennis' });
    expect(await sendDigests(new Date(NOON.getTime() + 5 * 3600 * 1000))).toBe(0);
    expect(mailsTo(u)).toHaveLength(1);
    // Next day it goes out.
    expect(await sendDigests(new Date(NOON.getTime() + DIGEST_GAP_MS))).toBe(1);
    expect(mailsTo(u)).toHaveLength(2);
    expect(await Notification.countDocuments({ user: u.user._id, emailStatus: 'queued' })).toBe(0);
  });

  it('lists at most 15 items', async () => {
    const u = await makeUser();
    for (let i = 0; i < 17; i += 1) await notify({ users: [u.user._id], type: 'new_event', title: `Neu: Event ${i}` });
    await sendDigests(NOON);
    const [mail] = mailsTo(u);
    expect(mail.subject).toBe('17 Neuigkeiten bei Hobbook');
    expect((mail.text.match(/^- Neu: Event/gm) || []).length).toBe(15);
    expect(mail.text).toContain('Und 2 weitere');
  });

  it('does nothing at night (Berlin time)', async () => {
    const u = await makeUser();
    await notify({ users: [u.user._id], type: 'new_event', title: 'Neu: A' });
    expect(await sendDigests(NIGHT)).toBe(0);
    expect(await sendDigests(new Date('2099-01-15T05:30:00Z'))).toBe(0); // 06:30 Berlin
    expect(mailsTo(u)).toHaveLength(0);
    expect(await Notification.countDocuments({ emailStatus: 'queued' })).toBe(1);
  });

  it('concurrent runs send only once', async () => {
    const u = await makeUser();
    await notify({ users: [u.user._id], type: 'new_event', title: 'Neu: A' });
    const results = await Promise.all([sendDigests(NOON), sendDigests(NOON), sendDigests(NOON)]);
    expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    expect(mailsTo(u)).toHaveLength(1);
  });

  it('skips queued items when emails or the category were switched off meanwhile', async () => {
    const u = await makeUser();
    await notify({ users: [u.user._id], type: 'new_event', title: 'Neu: A' });
    await setPrefs(u, { newEvents: false });
    expect(await sendDigests(NOON)).toBe(0);
    expect(mailsTo(u)).toHaveLength(0);
    expect((await Notification.findOne({ user: u.user._id }).lean()).emailStatus).toBe('skipped');
  });
});

describe('API', () => {
  it('PUT /users/me stores partial prefs and validates them', async () => {
    const u = await makeUser();
    let res = await api().put('/api/users/me').set(u.auth).send({ notifyPrefs: { questions: false } });
    expect(res.status).toBe(200);
    expect(res.body.user.notifyPrefs).toEqual({ questions: false, newEvents: true, digest: true });

    res = await api().put('/api/users/me').set(u.auth).send({ notifyPrefs: { digest: false } });
    expect(res.body.user.notifyPrefs).toEqual({ questions: false, newEvents: true, digest: false });

    for (const bad of [{ questions: 'nein' }, { games: false }, 'aus', [true], null]) {
      res = await api().put('/api/users/me').set(u.auth).send({ notifyPrefs: bad });
      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Ungültige Einstellung');
    }
    const stored = await User.findById(u.user._id).lean();
    expect(stored.notifyPrefs).toEqual({ questions: false, newEvents: true, digest: false });
  });

  it('GET /auth/me and the data export include the prefs', async () => {
    const u = await makeUser();
    await setPrefs(u, { newEvents: false });
    const me = await api().get('/api/auth/me').set(u.auth);
    expect(me.body.user.notifyPrefs).toEqual({ questions: true, newEvents: false, digest: true });
    const exp = await api().get('/api/users/me/export').set(u.auth);
    expect(exp.status).toBe(200);
    const data = typeof exp.body === 'object' && exp.body.account ? exp.body : JSON.parse(exp.text);
    expect(data.account.notifyPrefs).toEqual({ questions: true, newEvents: false, digest: true });
  });
});
