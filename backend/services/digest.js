import { Notification, User } from '../models/index.js';
import { sendMail } from './mailer.js';
import { renderEmail } from './emailTemplate.js';
import { appUrl } from '../utils/linkToken.js';
import { categoryAllowed } from './notify.js';

// Daily summary email: less urgent notices (questions, new events, new members)
// wait with emailStatus 'queued' and go out together, at most once per 20 hours
// and only in the daytime (Berlin). Safe to run every few minutes and from more
// than one process: each person is claimed atomically via lastDigestAt.

export const DIGEST_GAP_MS = 20 * 3600 * 1000;
export const DIGEST_MAX_ITEMS = 15;
const DAY_START = 7; // 07:00 Europe/Berlin
const DAY_END = 21; // until 21:00
const TIME_ZONE = 'Europe/Berlin';

const hourFormat = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' });
export const berlinHour = (date) => Number(hourFormat.format(date));
export const isDigestTime = (date) => {
  const h = berlinHour(date);
  return h >= DAY_START && h < DAY_END;
};

const shorten = (s, n = 140) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s || '');

async function mark(ids, emailStatus) {
  if (ids.length) await Notification.updateMany({ _id: { $in: ids }, emailStatus: 'queued' }, { $set: { emailStatus } });
}

/** One person: claim, collect, send, mark. Returns true when an email went out. */
async function digestFor(userId, now) {
  const claimed = await User.findOneAndUpdate(
    {
      _id: userId,
      $or: [{ lastDigestAt: { $exists: false } }, { lastDigestAt: null }, { lastDigestAt: { $lte: new Date(now - DIGEST_GAP_MS) } }],
    },
    { $set: { lastDigestAt: now } },
    // The document as it was before the claim (to give the slot back if nothing is left).
    { returnDocument: 'before', projection: 'name email emailNotifications isActive notifyPrefs lastDigestAt' }
  ).lean();
  if (!claimed) return false; // sent recently, or another runner has it

  const queued = await Notification.find({ user: userId, emailStatus: 'queued' })
    .sort({ createdAt: -1 })
    .select('type title body link')
    .lean();
  if (!queued.length) {
    await User.updateOne(
      { _id: userId, lastDigestAt: now },
      claimed.lastDigestAt ? { $set: { lastDigestAt: claimed.lastDigestAt } } : { $unset: { lastDigestAt: 1 } }
    );
    return false;
  }

  // Settings may have changed since the notices were queued.
  const blocked = claimed.emailNotifications === false || claimed.isActive === false;
  const wanted = blocked ? [] : queued.filter((n) => categoryAllowed(claimed, n.type));
  const wantedIds = new Set(wanted.map((n) => String(n._id)));
  await mark(
    queued.filter((n) => !wantedIds.has(String(n._id))).map((n) => n._id),
    'skipped'
  );
  if (!wanted.length) return false;

  const shown = wanted.slice(0, DIGEST_MAX_ITEMS);
  const more = wanted.length - shown.length;
  const title = wanted.length === 1 ? 'Eine Neuigkeit bei Hobbook' : `${wanted.length} Neuigkeiten bei Hobbook`;
  const { html, text } = renderEmail({
    title,
    lines: [
      'Hier ist deine Zusammenfassung. Absagen und Änderungen deiner Spiele bekommst du weiterhin sofort.',
      ...(more > 0 ? [`Und ${more} weitere in der App.`] : []),
    ],
    items: shown.map((n) => ({ label: n.title, href: `${appUrl()}${n.link || '/benachrichtigungen'}`, note: shorten(n.body) })),
    buttons: [{ label: 'Alle Benachrichtigungen', href: `${appUrl()}/benachrichtigungen`, primary: true }],
    footerLinks: [{ label: 'Benachrichtigungen einstellen', href: `${appUrl()}/profil/benachrichtigungen` }],
  });
  const result = await sendMail({ to: claimed.email, toName: claimed.name, subject: title, html, text });
  await mark(
    wanted.map((n) => n._id),
    result === 'sent' ? 'sent' : result === 'failed' ? 'failed' : 'skipped'
  );
  return result === 'sent';
}

/** Job step (runJobs): send due summaries. Returns the number of emails sent. */
export async function sendDigests(now = new Date()) {
  if (!isDigestTime(now)) return 0;
  const userIds = await Notification.distinct('user', { emailStatus: 'queued' });
  let sent = 0;
  for (const id of userIds) {
    try {
      if (await digestFor(id, now)) sent += 1;
    } catch (err) {
      console.error('[digest] failed:', err.message);
    }
  }
  return sent;
}
