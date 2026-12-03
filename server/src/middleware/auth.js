import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email
    },
    config.jwtSecret,
    { expiresIn: '24h' }
  );
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

export function createAuthMiddleware(db) {
  function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication token required' });
    }

    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const user = db.get('SELECT * FROM users WHERE id = ?', [payload.sub]);
      if (!user) {
        return res.status(401).json({ error: 'Account no longer exists' });
      }
      if (user.status !== 'active') {
        return res.status(403).json({ error: 'Account is deactivated. Contact administrator.' });
      }
      req.user = sanitizeUser(user);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token' });
    }
  }

  function requireRole(...allowedRoles) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
          error: `Access denied. Required role: ${allowedRoles.join(' or ')}`
        });
      }
      return next();
    };
  }

  return { requireAuth, requireRole };
}
