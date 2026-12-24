// Cloudflare Worker behind the static frontend (see wrangler.jsonc). Existing files
// (/, /assets/*, images) are served directly; every other request ends up here:
//  - an app path (/entdecken, /events/:id, …) gets index.html with status 200
//  - an unknown path gets the same page ("Seite nicht gefunden") with status 404
//  - a missing file gets a plain 404, never HTML
//  - shared links (/s/:code, /stammspiel/:id, /events/:id) get Open Graph tags with
//    name, time and place, so a link pasted into WhatsApp says what it is about
// A cron trigger also calls the API every 10 minutes: the free host stays awake,
// and reminders and decisions go out on time.
import sports from '../frontend/src/constants/sports.json'

const SPORT = Object.fromEntries(sports.map((s) => [s.key, s.label]))
const WEEKDAYS_SHORT = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const PREVIEW_TIMEOUT_MS = 2500
// A sleeping free instance needs up to a minute to start.
const WAKE_TIMEOUT_MS = 90_000

/** Paths of the React router; frontend/src/worker.test.ts checks them against App.tsx. */
export const APP_PATHS = [
  '/',
  '/login',
  '/registrieren',
  '/passwort-vergessen',
  '/passwort-neu/:token',
  '/email-bestaetigen/:token',
  '/anmelden/:token',
  '/feedback',
  '/entdecken',
  '/karte',
  '/events/neu',
  '/events/:id',
  '/events/:id/aushang',
  '/events/:id/bearbeiten',
  '/stammspiel/:key',
  '/stammspiel/:key/aushang',
  '/stammspiel/:groupId/bearbeiten',
  '/s/:key',
  '/datenschutz',
  '/impressum',
  '/ueber',
  '/regeln',
  '/leute/:id',
  '/antwort/:token',
  '/stumm/:token',
  '/meine-events',
  '/profil',
  '/profil/benachrichtigungen',
  '/profil/konto',
  '/benachrichtigungen',
  '/willkommen',
  '/admin',
  '/admin/events',
  '/admin/kennzahlen',
  '/admin/feedback',
  '/admin/fehler',
]
const APP_PATTERNS = APP_PATHS.map((p) => new RegExp(`^${p.replace(/:[A-Za-z]+/g, '[^/]+')}/?$`))
export const isAppPath = (pathname) => APP_PATTERNS.some((re) => re.test(pathname))

const PREVIEWS = [
  { re: /^\/s\/([A-Za-z0-9]{6,12})\/?$/, api: (k) => `/groups/${k}`, kind: 'group' },
  { re: /^\/stammspiel\/([a-f0-9]{24})\/?$/i, api: (k) => `/groups/${k}`, kind: 'group' },
  { re: /^\/events\/([a-f0-9]{24})\/?$/i, api: (k) => `/events/${k}`, kind: 'event' },
]

const when = (iso, tz) => {
  const d = new Date(iso)
  const day = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: tz }).format(d)
  const time = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(d)
  return `${day}, ${time} Uhr`
}

export function previewFor(kind, data) {
  if (kind === 'group') {
    const g = data.group
    const place = [g.location?.placeName, g.location?.city].filter(Boolean).join(', ')
    const next = g.upcoming
    const count = next ? ` · nächster Termin ${when(next.startAt, next.timezone)}: ${next.counts?.in ?? next.participantCount} von ${next.maxParticipants} dabei` : ''
    return {
      title: `${g.name} – jeden ${WEEKDAYS_SHORT[g.weekday]}., ${g.startTime} Uhr`,
      description: `${SPORT[g.sport] || 'Sport'} · ${place}${count}. Kostenlos mitspielen auf Hobbook.`,
    }
  }
  const e = data.event
  const place = [e.location?.placeName, e.location?.city].filter(Boolean).join(', ')
  return {
    title: e.title,
    description: `${SPORT[e.sport] || 'Sport'} · ${when(e.startAt, e.timezone)} · ${place} · ${e.participantCount} von ${e.maxParticipants} dabei. Kostenlos auf Hobbook.`,
  }
}

const apiUrl = (env, path) => `${env.API_URL.replace(/\/$/, '')}${path}`

async function loadPreview(env, pathname) {
  const route = PREVIEWS.find((r) => r.re.test(pathname))
  if (!route || !env.API_URL) return null
  try {
    const res = await fetch(apiUrl(env, route.api(pathname.match(route.re)[1])), {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(PREVIEW_TIMEOUT_MS),
      cf: { cacheTtl: 300, cacheEverything: true },
    })
    return res.ok ? previewFor(route.kind, await res.json()) : null
  } catch {
    return null // the page then keeps the general preview from index.html
  }
}

const content = (value) => ({ element: (el) => el.setAttribute('content', value) })

/** Called by the cron trigger. Throws on failure, so failed runs show up in Cloudflare. */
export async function wakeApi(env) {
  if (!env.API_URL) throw new Error('API_URL is not set')
  const signal = () => AbortSignal.timeout(WAKE_TIMEOUT_MS)
  const health = await fetch(`${new URL(env.API_URL).origin}/health`, { signal: signal() })
  if (!health.ok) throw new Error(`health answered ${health.status}`)
  if (!env.JOB_SECRET) return 'awake, jobs skipped: JOB_SECRET is not set'
  const jobs = await fetch(apiUrl(env, '/jobs/run'), { method: 'POST', headers: { 'x-job-secret': env.JOB_SECRET }, signal: signal() })
  if (!jobs.ok) throw new Error(`jobs answered ${jobs.status}`)
  return 'awake, jobs done'
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const isFile = /\.[A-Za-z0-9]+$/.test(url.pathname)
    if (isFile || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 })

    const known = isAppPath(url.pathname)
    const [page, preview] = await Promise.all([env.ASSETS.fetch(new URL('/', url)), known ? loadPreview(env, url.pathname) : null])
    const response = new Response(page.body, { status: known ? page.status : 404, headers: page.headers })
    // The validator belongs to "/", not to this address.
    response.headers.delete('etag')
    if (!known) response.headers.set('x-robots-tag', 'noindex')

    const rewriter = new HTMLRewriter().on('meta[property="og:url"]', content(`${url.origin}${url.pathname}`))
    if (preview) {
      const { title, description } = preview
      rewriter
        .on('title', { element: (el) => el.setInnerContent(`${title} · Hobbook`) })
        .on('meta[property="og:title"]', content(title))
        .on('meta[name="description"]', content(description))
        .on('meta[property="og:description"]', content(description))
    }
    return rewriter.transform(response)
  },

  async scheduled(_event, env) {
    console.log(await wakeApi(env))
  },
}
