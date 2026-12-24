import { isRevoked, issuedBeforePasswordChange, readSession } from '../services/session.js';

/**
 * Attach req.user when a valid Bearer token is present; never rejects.
 * Used by public read endpoints so they can mark "joined"/"isOrganizer".
 */
const optionalAuth = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return next();

  try {
    const { decoded, user } = await readSession(header.slice(7));
    // A session that was ended (e.g. by a password change) counts as signed out.
    const ended = issuedBeforePasswordChange(decoded, user) || isRevoked(decoded, user);
    if (user && user.isActive !== false && !ended) req.user = user;
  } catch {
    // Invalid/expired token on a public route: treat as anonymous.
  }
  return next();
};

export default optionalAuth;
