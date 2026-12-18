import { RequestHandler } from 'express';
import { User } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { ACCESS_COOKIE } from '../utils/cookies';
import { Role, verifyAccess } from '../utils/tokens';

/**
 * Access tokens are short-lived, but roles and account status are read from the database
 * on every authenticated request so a disabled or demoted account takes effect immediately.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.[ACCESS_COOKIE];
    if (!token) throw new ApiError(401, 'Please sign in to continue.', 'UNAUTHENTICATED');
    let payload: { sub: string; role: Role };
    try {
      payload = verifyAccess(token);
    } catch {
      throw new ApiError(401, 'Your session has expired. Please sign in again.', 'TOKEN_EXPIRED');
    }
    const user = await User.findById(payload.sub).select('role isActive').lean();
    if (!user || !user.isActive) throw new ApiError(401, 'Please sign in to continue.', 'UNAUTHENTICATED');
    req.user = { id: payload.sub, role: user.role };
    next();
  } catch (e) {
    next(e);
  }
};

export const optionalAuth: RequestHandler = async (req, _res, next) => {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (token) {
    try {
      const payload = verifyAccess(token);
      const user = await User.findById(payload.sub).select('role isActive').lean();
      if (user && user.isActive) req.user = { id: payload.sub, role: user.role };
    } catch {
      /* treated as guest */
    }
  }
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, 'Please sign in to continue.', 'UNAUTHENTICATED'));
    if (!roles.includes(req.user.role)) return next(new ApiError(403, 'You do not have access to this resource.', 'FORBIDDEN'));
    next();
  };
