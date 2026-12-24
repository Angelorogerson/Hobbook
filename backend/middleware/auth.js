import { demoRefusal } from './demo.js';
import { isRevoked, issuedBeforePasswordChange, readSession } from '../services/session.js';

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ message: 'Nicht autorisiert – kein Token' });
  }

  try {
    const { decoded, user } = await readSession(token);
    req.user = user;

    if (!req.user) {
      return res.status(401).json({ message: 'User nicht gefunden' });
    }
    if (req.user.isActive === false) {
      return res.status(401).json({ message: 'Dieses Konto ist gesperrt' });
    }
    if (issuedBeforePasswordChange(decoded, req.user)) {
      req.user = undefined;
      return res.status(401).json({ message: 'Dein Passwort wurde geändert. Bitte melde dich neu an.' });
    }

    if (isRevoked(decoded, req.user)) {
      req.user = undefined;
      return res.status(401).json({ message: 'Diese Sitzung wurde beendet. Bitte melde dich neu an.' });
    }
  } catch {
    return res.status(401).json({ message: 'Token ungültig oder abgelaufen' });
  }

  const refusal = await demoRefusal(req);
  if (refusal) return res.status(403).json({ message: refusal, code: 'demo' });
  return next();
};

export default protect;