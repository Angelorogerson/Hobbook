import crypto from 'node:crypto';
import { ConnectEvent, Group, User } from '../models/index.js';
import { newToken, sendVerifyMail, VERIFY_TTL_MS } from '../services/accountMail.js';
import { ACTIVE, joinOrWait, leaveAndPromote } from '../services/attendance.js';
import { isBlocked, removeMember, transferGroup } from '../services/groupAdmin.js';
import { findGroup, membership, serializeGroup } from '../services/groupView.js';
import { issueLoginLink } from '../services/loginLink.js';
import { notify } from '../services/notify.js';
import { afterPromotion } from '../services/promotion.js';
import { sessionUser, signToken } from '../services/session.js';
import { loadForHost, notFound, reply } from '../utils/groupResponses.js';
import { displayName } from '../utils/text.js';

// Joining, leaving and managing the members of a Stammspiel.

/**
 * Make `user` a member (atomic, no duplicates) and tell the hosts.
 * @returns {Promise<object|null>} the updated group, or null when nothing changed
 *   (already a member, ended or unknown Stammspiel)
 */
async function addMember(groupId, user) {
  const uid = user._id;
  const updated = await Group.findOneAndUpdate(
    { _id: groupId, active: true, 'members.user': { $ne: uid } },
    { $push: { members: { user: uid, joinedAt: new Date() } } },
    { returnDocument: 'after' }
  ).lean();
  if (!updated) return null;
  // Auto-in groups: a new member is planned for the next game straight away.
  const upcoming = await ConnectEvent.findOne({ group: updated._id, status: { $in: ACTIVE }, startAt: { $gt: new Date() } }).lean();
  if (upcoming && updated.rsvpMode === 'autoIn') await joinOrWait(upcoming._id, uid, { waitIfFull: true });
  await notify({
    users: [updated.organizer, ...(updated.coHosts || [])],
    type: 'joined_group',
    title: `${displayName(user.name)} ist jetzt bei ${updated.name}`,
    link: `/stammspiel/${updated._id}`,
    group: updated,
  });
  return updated;
}

/**
 * POST /api/groups/:id/join — { code? }: become a member. An unlisted Stammspiel
 * needs the invite code; without it, it looks as if it did not exist.
 */
export const joinGroup = async (req, res) => {
  const uid = req.user._id;
  const target = await Group.findById(req.params.id).select('blocked visibility inviteCode organizer coHosts members').lean();
  if (!target) return notFound(res);
  const me = membership(target, req.user);
  const invited = target.visibility === 'public' || req.validated.body.code === target.inviteCode || me.isMember || me.isHost;
  if (!invited) return notFound(res);
  if (isBlocked(target, uid)) return res.status(403).json({ message: 'Du kannst diesem Stammspiel nicht beitreten.' });
  const updated = await addMember(req.params.id, req.user);
  if (!updated) {
    const group = await Group.findById(req.params.id).lean();
    if (!group) return notFound(res);
    if (!group.active) return res.status(409).json({ message: 'Dieses Stammspiel wurde beendet' });
    return reply(res, req, group._id, { alreadyMember: true });
  }
  return reply(res, req, updated._id);
};

/**
 * POST /api/groups/:key/quick-join — join from the invite link with name and email only.
 * - New address: creates an account without a password (sign-in by email link later),
 *   makes the person a member and answers with a session, like registration does.
 * - Known address: nobody is signed in or added here. The owner of the address gets a
 *   sign-in link that leads back to this Stammspiel, where joining finishes.
 */
export const quickJoin = async (req, res) => {
  const { group, viaCode } = await findGroup(req.params.key);
  if (!group || (!viaCode && group.visibility !== 'public')) return notFound(res);
  if (group.isDemo) return res.status(403).json({ message: 'Das ist ein Beispiel. Ausprobieren kannst du es über „Demo ansehen“.', code: 'demo' });
  if (!group.active) return res.status(409).json({ message: 'Dieses Stammspiel wurde beendet' });
  const { name, email } = req.validated.body;
  const path = `/s/${group.inviteCode}`;

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.isActive !== false) {
      issueLoginLink(existing, path).catch((err) => console.error('[mail] failed:', err.message));
    }
    return res.json({
      status: 'check_email',
      message: 'Zu dieser E-Mail-Adresse gibt es schon ein Konto. Wir haben dir einen Anmelde-Link geschickt. Tippe ihn an, dann bist du gleich dabei.',
    });
  }

  const verify = newToken();
  const user = await User.create({
    name,
    email,
    // Nobody knows this password: the account signs in by email link until one is set.
    password: crypto.randomBytes(32).toString('hex'),
    passwordSet: false,
    ageConfirmedAt: new Date(),
    city: group.location?.city || undefined,
    sports: [group.sport],
    emailVerifyTokenHash: verify.hash,
    emailVerifyExpires: new Date(Date.now() + VERIFY_TTL_MS),
  });
  sendVerifyMail(user, verify.token).catch((err) => console.error('[mail] failed:', err.message));

  await addMember(group._id, user);
  const fresh = await findGroup(String(group._id));
  return res.status(201).json({
    status: 'joined',
    token: signToken(user),
    user: sessionUser(user),
    group: await serializeGroup(fresh.group, user, { viaCode: true }),
  });
};

/** POST /api/groups/:id/leave — leave the Stammspiel (and free a spot in the next game). */
export const leaveGroup = async (req, res) => {
  const uid = req.user._id;
  const group = await Group.findById(req.params.id).lean();
  if (!group) return notFound(res);
  if (String(group.organizer) === String(uid)) {
    return res.status(409).json({ message: 'Als Organisator:in kannst du nicht austreten. Beende das Stammspiel stattdessen.' });
  }
  await Group.updateOne({ _id: group._id }, { $pull: { members: { user: uid }, coHosts: uid } });
  const upcoming = await ConnectEvent.findOne({ group: group._id, status: { $in: ACTIVE }, startAt: { $gt: new Date() } }).lean();
  if (upcoming) {
    const r = await leaveAndPromote(upcoming._id, uid, { requireMember: true });
    if (r) await afterPromotion(r.after, r.promoted);
  }
  return reply(res, req, group._id);
};

/** POST /api/groups/:id/mute — { muted } no email or push for this Stammspiel (cancellations still arrive). */
export const muteGroup = async (req, res) => {
  const r = await Group.updateOne(
    { _id: req.params.id, 'members.user': req.user._id },
    { $set: { 'members.$.muted': req.validated.body.muted } }
  );
  if (!r.matchedCount) return notFound(res);
  return reply(res, req, req.params.id);
};

/** POST /api/groups/:id/transfer — { userId }: the organizer hands the Stammspiel to a member. */
export const transferOwnership = async (req, res) => {
  const group = await Group.findById(req.params.id).lean();
  if (!group) return notFound(res);
  if (String(group.organizer) !== String(req.user._id) && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Nur die Organisator:in kann das Stammspiel übergeben' });
  }
  const { userId } = req.validated.body;
  if (userId === String(group.organizer)) return res.status(400).json({ message: 'Das Stammspiel gehört schon dieser Person' });
  if (!(group.members || []).some((m) => String(m.user) === userId)) {
    return res.status(400).json({ message: 'Übergeben geht nur an Mitglieder' });
  }
  await transferGroup(group, userId);
  return reply(res, req, group._id);
};

/** POST /api/groups/:id/members/:userId/remove — { block? }: hosts remove (and optionally block) a member. */
export const removeMemberHandler = async (req, res) => {
  const group = await loadForHost(req, res);
  if (!group) return undefined;
  const target = req.params.userId;
  if (target === String(group.organizer)) return res.status(400).json({ message: 'Die Organisator:in kann nicht entfernt werden' });
  if (target === String(req.user._id)) return res.status(400).json({ message: 'Zum Austreten nutze „Stammspiel verlassen“' });
  const isCo = (group.coHosts || []).some((c) => String(c) === target);
  if (isCo && String(group.organizer) !== String(req.user._id) && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Co-Hosts kann nur die Organisator:in entfernen' });
  }
  const isMember = (group.members || []).some((m) => String(m.user) === target);
  if (!isMember && !req.validated.body.block) return res.status(404).json({ message: 'Diese Person ist kein Mitglied' });
  await removeMember(group, target, { block: !!req.validated.body.block });
  return reply(res, req, group._id);
};

/** POST /api/groups/:id/members/:userId/unblock — hosts lift a block. */
export const unblockMember = async (req, res) => {
  const group = await loadForHost(req, res);
  if (!group) return undefined;
  await Group.updateOne({ _id: group._id }, { $pull: { blocked: req.params.userId } });
  return reply(res, req, group._id);
};

/** POST /api/groups/:id/cohosts — organizer adds or removes a co-host (must be a member). */
export const setCoHost = async (req, res) => {
  const group = await Group.findById(req.params.id).lean();
  if (!group) return notFound(res);
  if (String(group.organizer) !== String(req.user._id) && req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Nur die Organisator:in kann Co-Hosts festlegen' });
  }
  const { userId, add } = req.validated.body;
  if (add && !(group.members || []).some((m) => String(m.user) === userId)) {
    return res.status(400).json({ message: 'Co-Hosts müssen Mitglied sein' });
  }
  await Group.updateOne({ _id: group._id }, add ? { $addToSet: { coHosts: userId } } : { $pull: { coHosts: userId } });
  return reply(res, req, group._id);
};
