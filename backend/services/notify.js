import { Notification, User, Group } from '../models/index.js';
import { sendMail } from './mailer.js';
import { sendPush } from './push.js';
import { renderEmail } from './emailTemplate.js';
import { appUrl, signLink } from '../utils/linkToken.js';

const uniqIds = (ids) => [...new Set(ids.filter(Boolean).map(String))];

/**
 * The three categories people can see in their settings. Everything not listed
 * here is "Meine Spiele" (invites, decisions, changes, cancellations …): always on.
 *   questions = "Fragen & Nachrichten", newEvents = "Neue Events".
 */
const CATEGORY_OF_TYPE = { comment: 'questions', new_event: 'newEvents', joined_group: 'newEvents' };
export const categoryOf = (type) => CATEGORY_OF_TYPE[type] || 'games';

/** Less urgent types: with the daily summary on, their emails wait for it. Push still goes right away. */
export const DIGEST_TYPES = ['comment', 'new_event', 'joined_group'];

/** Stored prefs with defaults filled in (older accounts have no sub-document). */
export const notifyPrefsOf = (u) => ({
  questions: u?.notifyPrefs?.questions !== false,
  newEvents: u?.notifyPrefs?.newEvents !== false,
  digest: u?.notifyPrefs?.digest !== false,
});

/** May this person get email/push for this type? (The in-app notice is always created.) */
export function categoryAllowed(user, type, important = false) {
  if (important) return true;
  const cat = categoryOf(type);
  return cat === 'games' || notifyPrefsOf(user)[cat];
}

/** Email buttons that answer a game without signing in (valid until kick-off). */
export function answerButtons(userId, event, { onlyOut = false } = {}) {
  const exp = new Date(event.startAt).getTime();
  const link = (a) => `${appUrl()}/antwort/${signLink({ t: 'answer', u: String(userId), e: String(event._id), a, exp })}`;
  const out = { label: 'Diesmal nicht', href: link('out') };
  return onlyOut ? [out] : [{ label: 'Ich bin dabei', href: link('in'), primary: true }, out];
}

export function muteLink(userId, groupId) {
  const exp = Date.now() + 365 * 24 * 3600 * 1000;
  return `${appUrl()}/stumm/${signLink({ t: 'mute', u: String(userId), g: String(groupId), exp })}`;
}

async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(size, queue.length) }, async () => {
      while (queue.length) await fn(queue.shift());
    })
  );
}

/**
 * Tell people about something: an in-app notice for everyone, plus email and
 * push for those who allow it (and haven't muted the Stammspiel).
 * @param {object} o
 * @param {Array} o.users          user ids
 * @param {string} o.type          see NOTIFICATION_TYPES
 * @param {string} o.title
 * @param {string} [o.body]
 * @param {string} [o.link]        app path
 * @param {object} [o.event]       event doc (for answer links)
 * @param {object|string} [o.group] group doc or id (mute + per-group settings)
 * @param {(user) => ({ lines?: string[], buttons?: object[] })|false} [o.email]  per-recipient email content, false = no email
 * @param {boolean} [o.important]  changes/cancellations: also sent when the Stammspiel is muted
 *                                 or the category is switched off, never held for the summary
 */
export async function notify({ users, type, title, body = '', link = '', event, group, email, important = false }) {
  const ids = uniqIds(users);
  if (!ids.length) return 0;

  let groupDoc = group && group.members ? group : null;
  const groupId = group ? String(group._id || group) : null;
  if (groupId && !groupDoc) groupDoc = await Group.findById(groupId).select('members').lean();
  const muted = new Set((groupDoc?.members || []).filter((m) => m.muted).map((m) => String(m.user)));

  const docs = await Notification.insertMany(
    ids.map((user) => ({ user, type, title, body, link, event: event?._id, group: groupId || undefined }))
  );

  let reach = ids.filter((id) => important || !muted.has(id));
  // Category switches only matter for "Fragen & Nachrichten" and "Neue Events".
  const switchable = !important && categoryOf(type) !== 'games';
  const canDigest = !important && DIGEST_TYPES.includes(type);
  let prefsById = new Map();
  if (reach.length && (switchable || (canDigest && email !== false))) {
    const withPrefs = await User.find({ _id: { $in: reach } }).select('notifyPrefs').lean();
    prefsById = new Map(withPrefs.map((u) => [String(u._id), u]));
    reach = reach.filter((id) => categoryAllowed(prefsById.get(id), type, important));
  }
  // Email
  if (email !== false && reach.length) {
    const status = new Map();
    let people = await User.find({ _id: { $in: reach }, emailNotifications: { $ne: false }, isActive: { $ne: false } })
      .select('name email')
      .lean();
    if (canDigest) {
      // These wait for the daily summary (services/digest.js).
      people = people.filter((u) => {
        if (!notifyPrefsOf(prefsById.get(String(u._id))).digest) return true;
        if (typeof email === 'function' && email(u) === false) return false;
        status.set(String(u._id), 'queued');
        return false;
      });
    }
    await pool(people, 5, async (u) => {
      const extra = typeof email === 'function' ? email(u) : {};
      if (extra === false) return;
      const footerLinks = [{ label: 'Benachrichtigungen einstellen', href: `${appUrl()}/profil#benachrichtigungen` }];
      if (groupId) footerLinks.push({ label: 'Dieses Stammspiel stummschalten', href: muteLink(u._id, groupId) });
      const { html, text } = renderEmail({
        title,
        lines: extra?.lines || (body ? [body] : []),
        buttons: extra?.buttons || (link ? [{ label: 'In Hobbook öffnen', href: `${appUrl()}${link}`, primary: true }] : []),
        footerLinks,
      });
      status.set(String(u._id), await sendMail({ to: u.email, toName: u.name, subject: title, html, text }));
    });
    const ops = docs
      .filter((d) => status.has(String(d.user)))
      .map((d) => ({ updateOne: { filter: { _id: d._id }, update: { $set: { emailStatus: status.get(String(d.user)) } } } }));
    if (ops.length) await Notification.bulkWrite(ops);
  }

  // Push (best effort)
  sendPush(reach, { title, body, url: link || '/' }).catch(() => {});
  return ids.length;
}
