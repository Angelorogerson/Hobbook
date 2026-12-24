import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';

// Sessions are signed tokens (JWT). Nothing is stored per session; instead a
// token stops working when the account's password or `sessionVersion` changes.

/** A session token for this account. `v` ties it to the account's current session version. */
export const signToken = (user) =>
  jwt.sign({ id: user._id, v: user.sessionVersion || 0 }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

/** What the app learns about the signed-in person when a session starts. */
export const sessionUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  emailVerified: Boolean(user.emailVerifiedAt),
  // false: the account signs in by email link (no password chosen yet)
  hasPassword: user.passwordSet !== false,
  ...(user.isDemo && { isDemo: true }),
});

/**
 * True when the token was issued before the account's password last changed
 * (reset by email or changed in the profile). JWT "iat" is in whole seconds.
 */
export const issuedBeforePasswordChange = (decoded, user) => {
  if (!user?.passwordChangedAt) return false;
  if (typeof decoded?.iat !== 'number') return true;
  return decoded.iat < Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
};

/** True when all sessions up to then were ended (see services/loginLink.js). */
export const isRevoked = (decoded, user) => (decoded?.v || 0) !== (user?.sessionVersion || 0);

/**
 * The account and claims behind a token.
 * @throws when the token is invalid or expired
 */
export async function readSession(token) {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(decoded.id).select('-password');
  return { decoded, user };
}
