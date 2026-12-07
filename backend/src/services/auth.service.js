// Registration, login and email flows. Supabase Auth holds the credentials.
import * as users from '../repositories/user.repository.js';
import { AppError } from '../utils/errors.js';

const verifyUrl = (config) => `${config.frontendUrl}/verify-email`;
const resetUrl = (config) => `${config.frontendUrl}/reset-password`;

export async function register({ db, auth, config }, data) {
  if (await users.findByEmail(db, data.email)) throw new AppError('EMAIL_EXISTS', 409, 'An account with this email already exists.');

  const { userId } = await auth.signUp({ email: data.email, password: data.password, redirectTo: verifyUrl(config) });
  try {
    await db.tx(async (t) => {
      // role is limited to customer or collector by validation
      const profile = await users.insertProfile(t, { ...data, id: userId });
      if (data.role === 'collector') await users.insertCollector(t, profile.public_id, data);
      await users.audit(t, profile.public_id, 'REGISTERED', 'profile', profile.public_id, { role: data.role });
    });
  } catch (error) {
    await auth.deleteUser(userId); // do not leave a login without a profile
    throw error;
  }
  return { email: data.email };
}

export async function login({ db, auth }, { email, password }) {
  const session = await auth.signIn(email, password);
  const profile = await users.findByAuthId(db, session.userId);
  if (!profile) throw new AppError('INVALID_CREDENTIALS', 401, 'The email or password is not correct.');
  if (!session.emailVerified) throw new AppError('EMAIL_NOT_VERIFIED', 403, 'Verify your email before logging in.');
  await users.syncFromAuth(db, profile, session);
  if (profile.account_status !== 'ACTIVE') throw new AppError('ACCOUNT_SUSPENDED', 403, 'This account is suspended.');
  return { token: session.token, user: await users.toApiUser(db, profile) };
}

export async function verifyEmail({ db, auth }, params) {
  const session = await auth.confirmEmail(params);
  if (!session.emailVerified) throw new AppError('LINK_EXPIRED', 400, 'The email is not verified yet.');
  const profile = await users.findByAuthId(db, session.userId);
  if (profile) await users.syncFromAuth(db, profile, session);
  return { verified: true };
}

// These two answer the same way whether or not the account exists.
export async function resendVerification({ auth, config }, email) {
  await auth.resendVerification(email, verifyUrl(config)).catch((e) => console.error('resend failed:', e.message));
  return { sent: true };
}

export async function forgotPassword({ auth, config }, email) {
  await auth.sendPasswordReset(email, resetUrl(config)).catch((e) => console.error('reset email failed:', e.message));
  return { sent: true };
}

export async function resetPassword({ auth }, { password, ...params }) {
  const session = await auth.userFromRecoveryLink(params);
  await auth.setPassword(session.userId, password);
  return { updated: true };
}

export async function changeEmail({ db, auth, config }, { profile, token }, email) {
  const other = await users.findByEmail(db, email);
  if (other && other.id !== profile.id) throw new AppError('EMAIL_EXISTS', 409, 'That email is already in use.');
  await auth.requestEmailChange(token, email, verifyUrl(config));
  return { sent: true };
}
