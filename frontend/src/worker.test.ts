import { afterEach, describe, expect, it, vi } from 'vitest'
import app from './App.tsx?raw'
// @ts-expect-error plain JavaScript without types
import worker, { APP_PATHS, isAppPath, previewFor, wakeApi } from '../../worker/index.js'

const env = { API_URL: 'https://api.test/api', JOB_SECRET: 'geheim' }

afterEach(() => vi.unstubAllGlobals())

describe('worker paths', () => {
  it('knows exactly the paths of the React router', () => {
    const routes = [...app.matchAll(/<Route path=(?:"([^"]+)"|\{DISCOVER_PATH\})/g)].map((m) => m[1] || '/entdecken').filter((p) => p !== '*')
    expect(routes.length).toBeGreaterThan(30)
    expect([...APP_PATHS].sort()).toEqual([...new Set(routes)].sort())
  })

  it('tells app paths from unknown ones', () => {
    for (const p of ['/', '/entdecken', '/entdecken/', '/events/abc', '/s/uniplatz', '/admin/fehler']) expect(isAppPath(p)).toBe(true)
    for (const p of ['/gibt-es-nicht', '/events', '/events/a/b/c', '/wp-login.php']) expect(isAppPath(p)).toBe(false)
  })

  it('answers a missing file with a plain 404 instead of HTML', async () => {
    const ASSETS = { fetch: vi.fn() }
    const res = await worker.fetch(new Request('https://hobbook.test/assets/alt-123.js'), { ...env, ASSETS })
    expect(res.status).toBe(404)
    expect(await res.text()).toBe('Not found')
    expect(ASSETS.fetch).not.toHaveBeenCalled()
  })
})

describe('worker previews', () => {
  it('describes a Stammspiel with weekday, time, place and count', () => {
    const p = previewFor('group', {
      group: {
        name: 'Uni-Platz',
        sport: 'basketball',
        weekday: 4,
        startTime: '19:00',
        location: { placeName: 'Court', city: 'Kaiserslautern' },
        upcoming: { startAt: '2026-12-31T18:00:00Z', timezone: 'Europe/Berlin', participantCount: 4, maxParticipants: 12 },
      },
    })
    expect(p.title).toBe('Uni-Platz – jeden Do., 19:00 Uhr')
    expect(p.description).toContain('Basketball · Court, Kaiserslautern')
    expect(p.description).toContain('4 von 12 dabei')
  })
})

describe('worker cron', () => {
  it('wakes the API and runs the jobs with the secret', async () => {
    const calls: [string, RequestInit][] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push([url, init])
      return new Response('{}')
    })
    await wakeApi(env)
    expect(calls.map((c) => c[0])).toEqual(['https://api.test/health', 'https://api.test/api/jobs/run'])
    expect(calls[1][1]).toMatchObject({ method: 'POST', headers: { 'x-job-secret': 'geheim' } })
  })

  it('fails visibly when the API is down, and skips the jobs without a secret', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 502 }))
    await expect(wakeApi(env)).rejects.toThrow('502')
    const ok = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', ok)
    expect(await wakeApi({ API_URL: env.API_URL })).toMatch(/skipped/)
    expect(ok).toHaveBeenCalledTimes(1)
  })
})
