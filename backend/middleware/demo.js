import { ConnectEvent, Group } from '../models/index.js';

// Keeps the public demo and real accounts apart. Runs inside `protect` for every
// request that changes something, so a new endpoint is closed to demo accounts
// until it is listed here.

const ID = '[a-f\\d]{24}';
const TARGET = new RegExp(`^/api/(events|groups)/(${ID})(/.*)?$`, 'i');

const DEMO_ALLOWED = [
  ['POST', /^\/api\/(events|groups)$/],
  ['PATCH', new RegExp(`^/api/(events|groups)/${ID}$`, 'i')],
  ['DELETE', new RegExp(`^/api/(events|groups)/${ID}$`, 'i')],
  ['POST', new RegExp(`^/api/events/${ID}/(join|leave|waitlist|answer|confirm-spot|decide|cancel|dispute)$`, 'i')],
  ['PUT', new RegExp(`^/api/events/${ID}/no-shows$`, 'i')],
  ['POST', new RegExp(`^/api/groups/${ID}/(join|leave|mute|skip|remind|transfer|cohosts)$`, 'i')],
  ['POST', new RegExp(`^/api/groups/${ID}/members/${ID}/(remove|unblock)$`, 'i')],
  ['POST', /^\/api\/notifications\/read$/],
  ['PUT', /^\/api\/users\/me$/],
  ['DELETE', /^\/api\/users\/me$/],
];
const SAVE = new RegExp(`^/api/events/${ID}/save$`, 'i');

/**
 * Why this person may not make this change, or null when they may.
 * Everyone may bookmark; admins may moderate the examples.
 */
export async function demoRefusal(req) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return null;
  const path = req.originalUrl.split('?')[0].replace(/\/+$/, '');
  const isDemo = req.user.isDemo === true;
  if (SAVE.test(path)) return null;

  if (isDemo && !DEMO_ALLOWED.some(([method, pattern]) => method === req.method && pattern.test(path))) {
    return 'Das geht in der Demo nicht. Mit einem eigenen kostenlosen Konto kannst du alles nutzen.';
  }
  // The name is visible to others, so it stays "Demo Gast".
  if (isDemo && path === '/api/users/me' && req.body?.name !== undefined && req.body.name !== req.user.name) {
    return 'In der Demo lässt sich der Name nicht ändern.';
  }

  const target = path.match(TARGET);
  if (!target || req.user.role === 'admin') return null;
  const Model = target[1].toLowerCase() === 'events' ? ConnectEvent : Group;
  const doc = await Model.findById(target[2]).select('isDemo').lean();
  if (!doc || !!doc.isDemo === isDemo) return null;
  return isDemo
    ? 'In der Demo kannst du nur bei Beispielen mitmachen.'
    : 'Das ist ein Beispiel. Ausprobieren kannst du es über „Demo ansehen“.';
}

/** Fields for something this person creates: demo content is never public and expires with the account. */
export const demoFields = (user) => (user.isDemo ? { isDemo: true, expiresAt: user.expiresAt, visibility: 'unlisted' } : {});
