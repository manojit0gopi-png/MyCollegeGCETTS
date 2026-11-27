import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getDb, sanitizeUser } from './db';
import type { UserProfile, UserRole } from '../src/types';

const JWT_SECRET = process.env.JWT_SECRET || 'campuscare-local-dev-secret-2026';

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

export function signAuthToken(user: UserProfile): string {
  return jwt.sign(
    {
      sub: user.id,
      campusId: user.campusId,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyTokenToUser(token: string): UserProfile | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { sub?: string };
    if (!decoded?.sub) return null;
    const db = getDb();
    const found = db.users.find((u) => u.id === decoded.sub && u.active);
    return found ? sanitizeUser(found) : null;
  } catch {
    return null;
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : undefined;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const token = bearerToken || queryToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const user = verifyTokenToUser(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }

  req.user = user;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
