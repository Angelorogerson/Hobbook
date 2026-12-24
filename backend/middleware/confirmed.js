import { ConnectEvent, Group } from '../models/index.js';

// Joining from an invite link with name and email creates an account at once,
// before anybody proved that the address is theirs. Until then the account can
// only be used for the Stammspiel it was created for.

const isUnconfirmed = (user) => user.passwordSet === false && !user.emailVerifiedAt;

const refuse = (res) =>
  res.status(403).json({
    message: 'Bitte bestätige zuerst deine E-Mail-Adresse. Den Link findest du in unserer E-Mail an dich.',
    code: 'email_unconfirmed',
  });

/** For actions outside the account's own Stammspiel (creating events, joining other groups …). */
export const requireConfirmed = (req, res, next) => (isUnconfirmed(req.user) ? refuse(res) : next());

/** For actions on one event (/:id): allowed when it belongs to a Stammspiel the person is a member of. */
export const requireConfirmedOrOwnGame = async (req, res, next) => {
  if (!isUnconfirmed(req.user)) return next();
  const event = await ConnectEvent.findById(req.params.id).select('group').lean();
  if (!event) return next(); // the controller answers 404
  const own = event.group && (await Group.exists({ _id: event.group, 'members.user': req.user._id }));
  return own ? next() : refuse(res);
};
