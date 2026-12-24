import { describe, it, expect, vi, afterEach } from 'vitest';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { api, insertEvent, makeUser, hoursFromNow } from './helpers.js';

describe('request log', () => {
  afterEach(() => {
    process.env.NODE_ENV = 'test';
    vi.restoreAllMocks();
  });

  it('logs the route pattern with an id, and no code, email, token or address', async () => {
    const { user, token, auth } = await makeUser();
    process.env.NODE_ENV = 'production';
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const res = await api().get('/api/groups/geheim12?email=a@b.de').set(auth).set('X-Forwarded-For', '203.0.113.9, 10.0.0.1');
    expect(res.status).toBe(404);

    const raw = log.mock.calls.map((c) => c[0]).find((l) => l.startsWith('{'));
    expect(JSON.parse(raw)).toMatchObject({ id: res.headers['x-request-id'], level: 'warn', method: 'GET', route: '/api/groups/:key', status: 404, hops: 2 });
    for (const secret of ['geheim12', 'a@b.de', '203.0.113.9', token, user.email, String(user._id)]) expect(raw).not.toContain(secret);
  });
});

describe('my events', () => {
  it('returns everything upcoming and past games page by page', async () => {
    const { user, auth } = await makeUser();
    await insertEvent(user, { title: 'Kommt noch' });
    for (let i = 1; i <= 35; i += 1) {
      await insertEvent(user, { title: `Alt ${i}`, startAt: hoursFromNow(-24 * i), endAt: hoursFromNow(-24 * i + 1) });
    }
    const first = (await api().get('/api/events/me').set(auth)).body;
    expect(first.more).toEqual({ created: true, joined: false });
    expect(first.created).toHaveLength(31);
    expect(first.created.at(-1).title).toBe('Kommt noch');

    const next = (await api().get('/api/events/me').query({ before: first.created[0].startAt }).set(auth)).body;
    expect(next.more.created).toBe(false);
    const all = new Set([...first.created, ...next.created].map((e) => e._id));
    expect(all.size).toBe(36);
    expect((await api().get('/api/events/me?before=quatsch').set(auth)).status).toBe(400);
  });
});

// Windows has no SIGTERM: there the process is killed without a chance to react. CI runs Linux.
describe.skipIf(process.platform === 'win32')('shutdown', () => {
  it('ends with code 0 on SIGTERM', async () => {
    const { host, port } = mongoose.connection;
    const child = spawn(process.execPath, ['server.js'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(48), PORT: '0', JOBS_INTERVAL_MIN: '0', MONGODB_URI: `mongodb://${host}:${port}/shutdown` },
    });
    let out = '';
    child.stderr.on('data', (d) => (out += d));
    await new Promise((resolve, reject) => {
      child.stdout.on('data', (d) => {
        out += d;
        if (out.includes('running on port')) resolve();
      });
      child.on('exit', () => reject(new Error(out)));
    });
    child.removeAllListeners('exit');
    const code = new Promise((resolve) => child.on('exit', resolve));
    child.kill('SIGTERM');
    expect(await code).toBe(0);
    expect(out).toContain('[server] stopped');
  });
});
