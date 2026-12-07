// Who is calling, and what may they do. The role always comes from OUR database,
// never from anything the browser sends.
import { AppError, forbidden } from '../utils/errors.js';
import * as users from '../repositories/user.repository.js';

export const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// bearer token -> Supabase check -> profile -> verified email -> active account
export const authenticate = ({ db, auth }) =>
  handle(async (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const session = token ? await auth.getUser(token) : null;
    if (!session) throw new AppError('UNAUTHENTICATED', 401, 'Please log in again.');

    const profile = await users.findByAuthId(db, session.userId);
    if (!profile) throw new AppError('UNAUTHENTICATED', 401, 'This account has no profile.');
    if (!session.emailVerified) throw new AppError('EMAIL_NOT_VERIFIED', 403, 'Verify your email first.');
    await users.syncFromAuth(db, profile, session);
    if (profile.account_status !== 'ACTIVE') throw new AppError('ACCOUNT_SUSPENDED', 403, 'This account is suspended.');

    req.token = token;
    req.user = profile;
    next();
  });

export const authorize = (...roles) =>
  (req, res, next) => (roles.includes(req.user.role) ? next() : next(forbidden()));

// For collector actions beyond the dashboard: the registration must be approved.
export const approvedCollector = ({ db }) =>
  handle(async (req, res, next) => {
    const collector = await users.findCollectorByUser(db, req.user.public_id);
    if (!collector || collector.approval_status !== 'APPROVED' || collector.suspended) {
      throw forbidden('Your collector account is not approved for this.');
    }
    req.collector = collector;
    next();
  });
