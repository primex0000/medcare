import { getDb } from '../db/database.js';
import { verifyToken } from '../utils/token.js';

/**
 * Authenticate requests via Bearer token and attach req.user.
 */
export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload || !payload.sub) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, name, phone, email, role, created_at FROM users WHERE id = ?')
    .get(Number(payload.sub));

  if (!user) {
    return res.status(401).json({ error: 'User account not found' });
  }

  req.user = user;
  next();
}

/**
 * Enforce that req.user has one of the allowed roles.
 * @param {...string} allowedRoles
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    next();
  };
}
