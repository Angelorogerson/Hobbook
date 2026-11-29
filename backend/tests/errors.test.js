import { describe, it, expect, vi, afterEach } from 'vitest';
import { api, makeUser } from './helpers.js';
import { ErrorReport, Feedback } from '../models/index.js';
import { recordServerError, normalizeMessage, cleanPath } from '../services/errorReports.js';

const report = (body, headers = {}) => api().post('/api/errors').set(headers).send(body);

async function waitFor(fn, ms = 3000) {
  const start = Date.now();
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() - start > ms) return value;
    await new Promise((r) => setTimeout(r, 25));
  }
}

afterEach(() => vi.restoreAllMocks());

describe('POST /api/errors', () => {
  it('stores a report and answers 204', async () => {
    const res = await report(
      { message: 'TypeError: x is undefined', stack: 'TypeError: x\n    at Foo (app.js:1:2)', path: '/entdecken', release: 'abc123' },
      { 'User-Agent': 'TestBrowser/1.0' }
    );
    expect(res.status).toBe(204);
    const items = await ErrorReport.find().lean();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      source: 'client',
      message: 'TypeError: x is undefined',
      path: '/entdecken',
      release: 'abc123',
      userAgent: 'TestBrowser/1.0',
      count: 1,
      resolved: false,
    });
    expect(items[0].fingerprint).toMatch(/^[0-9a-f]{64}$/);
    // No personal data fields at all.
    expect(items[0]).not.toHaveProperty('user');
  });

  it('groups the same error (numbers and ids ignored) and keeps different ones apart', async () => {
    const stack = 'Error\n    at render (Page.tsx:10:5)';
    await report({ message: 'Event 64b7f0c2a1b2c3d4e5f60718 not found (code 3)', stack, path: '/a' });
    await report({ message: 'Event 64b7f0c2a1b2c3d4e5f60799 not found (code 7)', stack, path: '/b' });
    await report({ message: 'Something else', stack, path: '/a' });

    const items = await ErrorReport.find().sort({ count: -1 }).lean();
    expect(items).toHaveLength(2);
    expect(items[0].count).toBe(2);
    expect(items[0].path).toBe('/b');
    expect(items[1].count).toBe(1);
  });

  it('opens a resolved entry again when it comes back', async () => {
    await report({ message: 'Boom', path: '/' });
    await ErrorReport.updateMany({}, { $set: { resolved: true } });
    await report({ message: 'Boom', path: '/' });
    const [item] = await ErrorReport.find().lean();
    expect(item.count).toBe(2);
    expect(item.resolved).toBe(false);
    expect(item.lastSeen.getTime()).toBeGreaterThanOrEqual(item.firstSeen.getTime());
  });

  it('rejects invalid input with 400', async () => {
    expect((await report({})).status).toBe(400);
    expect((await report({ message: '' })).status).toBe(400);
    expect((await report({ message: 42 })).status).toBe(400);
    expect((await report({ message: 'x'.repeat(501) })).status).toBe(400);
    expect((await report({ message: 'ok', stack: 'x'.repeat(4001) })).status).toBe(400);
    expect((await report({ message: 'ok', path: 'entdecken' })).status).toBe(400);
    expect((await report({ message: 'ok', path: `/${'x'.repeat(200)}` })).status).toBe(400);
    expect((await report({ message: 'ok', release: 'x'.repeat(61) })).status).toBe(400);
    expect(await ErrorReport.countDocuments()).toBe(0);
  });

  it('never stores a query string or hash', async () => {
    await report({ message: 'Boom', path: '/suche?email=a@b.de#top' });
    const [item] = await ErrorReport.find().lean();
    expect(item.path).toBe('/suche');
  });

  it('truncates a long User-Agent', async () => {
    await report({ message: 'Boom' }, { 'User-Agent': 'U'.repeat(1000) });
    const [item] = await ErrorReport.find().lean();
    expect(item.userAgent.length).toBe(300);
  });
});

describe('admin endpoints', () => {
  it('only admins can list, patch and delete', async () => {
    await report({ message: 'Boom', path: '/' });
    const [item] = await ErrorReport.find().lean();
    const { auth } = await makeUser();

    expect((await api().get('/api/errors')).status).toBe(401);
    expect((await api().get('/api/errors').set(auth)).status).toBe(403);
    expect((await api().patch(`/api/errors/${item._id}`).set(auth).send({ resolved: true })).status).toBe(403);
    expect((await api().delete(`/api/errors/${item._id}`).set(auth)).status).toBe(403);
    expect(await ErrorReport.countDocuments()).toBe(1);
  });

  it('lists newest first, filters by status, resolves and deletes', async () => {
    const { auth } = await makeUser({ role: 'admin' });
    await report({ message: 'Older', path: '/' });
    await new Promise((r) => setTimeout(r, 10));
    await report({ message: 'Newer', path: '/' });

    let res = await api().get('/api/errors').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.errors.map((e) => e.message)).toEqual(['Newer', 'Older']);
    const older = res.body.errors[1];

    res = await api().patch(`/api/errors/${older._id}`).set(auth).send({ resolved: true });
    expect(res.status).toBe(200);
    expect(res.body.error.resolved).toBe(true);

    res = await api().get('/api/errors?status=open').set(auth);
    expect(res.body.errors.map((e) => e.message)).toEqual(['Newer']);
    res = await api().get('/api/errors?status=resolved').set(auth);
    expect(res.body.errors.map((e) => e.message)).toEqual(['Older']);
    expect((await api().get('/api/errors?status=bogus').set(auth)).status).toBe(400);

    expect((await api().patch(`/api/errors/${older._id}`).set(auth).send({ resolved: 'yes' })).status).toBe(400);

    res = await api().delete(`/api/errors/${older._id}`).set(auth);
    expect(res.status).toBe(200);
    expect(await ErrorReport.countDocuments()).toBe(1);
    expect((await api().delete(`/api/errors/${older._id}`).set(auth)).status).toBe(404);
  });
});

describe('server errors', () => {
  it('a thrown error in a route becomes a server entry, the client gets the normal 500', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Feedback, 'create').mockRejectedValueOnce(new Error('Datenbank weg 123'));

    const res = await api()
      .post('/api/feedback?secret=1')
      .send({ kind: 'idea', text: 'Eine gute Idee für euch' });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Interner Serverfehler' });

    const item = await waitFor(() => ErrorReport.findOne({ source: 'server' }).lean());
    expect(item).toBeTruthy();
    expect(item.message).toContain('Datenbank weg 123');
    expect(item.path).toBe('/api/feedback');
    expect(JSON.stringify(item)).not.toContain('gute Idee');
  });

  it('recordServerError never throws, even with nonsense input', () => {
    expect(() => recordServerError(undefined, undefined)).not.toThrow();
    expect(() => recordServerError(null, { originalUrl: 42 })).not.toThrow();
  });
});

describe('helpers', () => {
  it('normalizes numbers and ids, cleans paths', () => {
    expect(normalizeMessage('id 64b7f0c2a1b2c3d4e5f60718 at 12')).toBe('id <id> at <n>');
    expect(cleanPath('https://x.de/a/b?c=1#d')).toBe('/a/b');
    expect(cleanPath('kein-pfad')).toBe('');
  });
});
