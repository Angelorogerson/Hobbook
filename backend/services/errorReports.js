import crypto from 'node:crypto';
import { ErrorReport } from '../models/index.js';

/**
 * Error reports: crashes in the app and 5xx errors on the server, grouped by a
 * fingerprint so the same problem is one entry with a count. Never personal data:
 * no user id, no email, no request body, paths without query string or hash.
 */

const MESSAGE_MAX = 500;
const STACK_MAX = 4000;
const PATH_MAX = 200;
const UA_MAX = 300;
const RELEASE_MAX = 60;

const cut = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

/** Only the path: no host, query string or hash. */
export function cleanPath(value) {
  if (typeof value !== 'string') return '';
  const path = value.replace(/^[a-z][a-z\d+.-]*:\/\/[^/?#]*/i, '').split(/[?#]/)[0];
  return path.startsWith('/') ? path.slice(0, PATH_MAX) : '';
}

/** Numbers, hex ids and UUIDs vary between occurrences of the same problem. */
export function normalizeMessage(message) {
  return String(message || '')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
    .replace(/\b[0-9a-f]{24}\b/gi, '<id>')
    .replace(/\d+/g, '<n>')
    .trim();
}

/** The first "at ..." line of a stack, without line/column numbers (they shift with every build). */
export function firstFrame(stack) {
  if (typeof stack !== 'string') return '';
  const line = stack.split('\n').map((l) => l.trim()).find((l) => l.startsWith('at ') || /@/.test(l)) || '';
  return line.replace(/:\d+(:\d+)?\)?$/, '').replace(/\?[^\s)]*/g, '');
}

export function fingerprintOf(source, message, stack) {
  return crypto
    .createHash('sha256')
    .update(`${source}\n${normalizeMessage(message)}\n${firstFrame(stack)}`)
    .digest('hex');
}

/** Store one occurrence: a new entry, or count up the existing one (and open it again). */
export async function recordError({ source, message, stack = '', path = '', userAgent = '', release = '' }) {
  const msg = cut(String(message || 'Unbekannter Fehler'), MESSAGE_MAX) || 'Unbekannter Fehler';
  const st = cut(stack, STACK_MAX);
  const now = new Date();
  const fingerprint = fingerprintOf(source, msg, st);
  const update = {
    $inc: { count: 1 },
    $set: {
      lastSeen: now,
      resolved: false,
      message: msg,
      stack: st,
      path: cleanPath(path),
      userAgent: cut(userAgent, UA_MAX),
      release: cut(release, RELEASE_MAX),
    },
    $setOnInsert: { source, fingerprint, firstSeen: now },
  };
  try {
    await ErrorReport.updateOne({ fingerprint }, update, { upsert: true });
  } catch (err) {
    // Two first reports at the same moment: the second upsert loses the race. Retry once as an update.
    if (err?.code !== 11000) throw err;
    await ErrorReport.updateOne({ fingerprint }, { $inc: update.$inc, $set: update.$set });
  }
}

/**
 * A 5xx in the final error handler. Fire-and-forget: never throws, never waits.
 */
export function recordServerError(err, req) {
  try {
    const message = (err && (err.message || String(err))) || 'Interner Serverfehler';
    const path = cleanPath(req?.originalUrl || req?.url || '');
    const method = req?.method ? `${req.method} ` : '';
    recordError({
      source: 'server',
      message: `${method}${message}`,
      stack: err?.stack || '',
      path,
      userAgent: req?.get?.('user-agent') || '',
      release: process.env.RENDER_GIT_COMMIT ? process.env.RENDER_GIT_COMMIT.slice(0, 12) : '',
    }).catch(() => {});
  } catch {
    // Reporting must never break the response.
  }
}
