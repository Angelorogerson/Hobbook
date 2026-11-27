import { User } from '../models/index.js';
import { hashToken, newToken, sendLoginLinkMail } from './accountMail.js';

// Sign-in by email link ("Anmelden per Link"): for accounts without a password
// (created by joining a Stammspiel with name and email) and for anyone who
// prefers it. Only a hash of the one-time token is stored.

export const LOGIN_LINK_TTL_MS = 20 * 60 * 1000; // 20 minutes

/** Only app paths such as "/s/abc": never another site ("//evil.example", "https://…"). */
export function safeNext(next) {
  if (typeof next !== 'string' || next.length > 200) return '';
  if (!next.startsWith('/') || next.startsWith('//')) return '';
  if (/[\s\\]/.test(next)) return '';
  return next;
}

/**
 * Store a fresh one-time token for this account and email the link.
 * @returns {Promise<'sent'|'failed'|'skipped'>} never throws
 */
export async function issueLoginLink(user, next = '') {
  const link = newToken();
  await User.updateOne(
    { _id: user._id },
    { $set: { loginTokenHash: link.hash, loginTokenExpires: new Date(Date.now() + LOGIN_LINK_TTL_MS) } }
  );
  return sendLoginLinkMail(user, link.token, safeNext(next));
}

/**
 * Claim a token in one step, so a link can never be used twice.
 * The link went to the account's address, so the address counts as confirmed.
 * @returns {Promise<object|null>} the user, or null for an unknown, used or expired link
 */
export async function consumeLoginLink(token) {
  return User.findOneAndUpdate(
    { loginTokenHash: hashToken(token), loginTokenExpires: { $gt: new Date() } },
    [
      {
        $set: {
          emailVerifiedAt: { $ifNull: ['$emailVerifiedAt', '$$NOW'] },
          loginTokenHash: '$$REMOVE',
          loginTokenExpires: '$$REMOVE',
          emailVerifyTokenHash: '$$REMOVE',
          emailVerifyExpires: '$$REMOVE',
        },
      },
    ],
    { new: true }
  );
}
