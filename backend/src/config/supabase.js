// Supabase Auth adapter. Passwords are handled only by Supabase; this server never stores them.
// The service-role key is used here, on the server, and nowhere else.
import { createClient } from '@supabase/supabase-js';
import { AppError } from '../utils/errors.js';

const OPTIONS = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

// The payload of a token that Supabase has ALREADY verified (used to see how it was obtained).
function authMethods(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return (payload.amr ?? []).map((entry) => entry.method ?? entry);
  } catch {
    return [];
  }
}

// A network failure or Supabase outage must not look like a wrong password or an expired login.
const isOutage = (error) => error?.name === 'AuthRetryableFetchError' || error?.status === 0 || error?.status >= 500;
const checkReachable = (error) => {
  if (error && isOutage(error)) throw new AppError('INTERNAL_ERROR', 503, 'The sign-in service is not available. Try again shortly.');
};

const linkError = (error) =>
  /expired|invalid|not found/i.test(error?.message ?? '') || error?.code === 'otp_expired'
    ? new AppError('LINK_EXPIRED', 400, 'This link is invalid or has expired.')
    : new AppError('INTERNAL_ERROR', 500, 'The link could not be checked.');

export function createSupabaseAuth(config) {
  const admin = createClient(config.supabaseUrl, config.supabaseServiceKey, OPTIONS);
  // a fresh client per call, so one user's session can never leak into another request
  const anon = () => createClient(config.supabaseUrl, config.supabaseAnonKey, OPTIONS);

  const toUser = (user) => ({ userId: user.id, email: user.email, emailVerified: Boolean(user.email_confirmed_at) });

  async function verifyLink(params, allowedTypes) {
    if (params.token_hash) {
      const type = allowedTypes.includes(params.type) ? params.type : allowedTypes[0];
      const { data, error } = await anon().auth.verifyOtp({ token_hash: params.token_hash, type });
      checkReachable(error);
      if (error || !data.user) throw linkError(error);
      return { user: toUser(data.user), token: data.session?.access_token ?? null };
    }
    if (params.access_token) {
      const { data, error } = await admin.auth.getUser(params.access_token);
      checkReachable(error);
      if (error || !data.user) throw linkError(error ?? { message: 'invalid' });
      return { user: toUser(data.user), token: params.access_token };
    }
    throw new AppError('LINK_EXPIRED', 400, 'This link is missing its token.');
  }

  return {
    async signUp({ email, password, redirectTo }) {
      const { data, error } = await anon().auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
      checkReachable(error);
      if (error) {
        if (/already registered|already exists/i.test(error.message)) throw new AppError('EMAIL_EXISTS', 409, 'An account with this email already exists.');
        if (error.status === 429) throw new AppError('RATE_LIMITED', 429, 'Too many attempts. Try again later.');
        throw new AppError('VALIDATION_ERROR', 400, error.message);
      }
      // Supabase hides existing accounts by returning a user without identities
      if (!data.user || data.user.identities?.length === 0) throw new AppError('EMAIL_EXISTS', 409, 'An account with this email already exists.');
      return { userId: data.user.id };
    },

    async signIn(email, password) {
      const { data, error } = await anon().auth.signInWithPassword({ email, password });
      checkReachable(error);
      if (error) {
        if (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message)) {
          throw new AppError('EMAIL_NOT_VERIFIED', 403, 'Verify your email before logging in.');
        }
        if (error.status === 429) throw new AppError('RATE_LIMITED', 429, 'Too many attempts. Try again later.');
        throw new AppError('INVALID_CREDENTIALS', 401, 'The email or password is not correct.');
      }
      return { token: data.session.access_token, ...toUser(data.user) };
    },

    // Asks Supabase whether the bearer token is genuine and current.
    async getUser(token) {
      const { data, error } = await admin.auth.getUser(token);
      checkReachable(error);
      return error || !data.user ? null : toUser(data.user);
    },

    async signOut(token) {
      await admin.auth.admin.signOut(token).catch(() => {});
    },

    async resendVerification(email, redirectTo) {
      await anon().auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo } });
    },

    async sendPasswordReset(email, redirectTo) {
      await anon().auth.resetPasswordForEmail(email, { redirectTo });
    },

    async confirmEmail(params) {
      const { user } = await verifyLink(params, ['signup', 'email', 'email_change', 'invite']);
      return user;
    },

    // Only a password-recovery link may set a new password: an ordinary session token may not.
    async userFromRecoveryLink(params) {
      const { user, token } = await verifyLink(params, ['recovery']);
      if (!params.token_hash && !authMethods(token).some((m) => m === 'recovery' || m === 'otp')) {
        throw new AppError('LINK_EXPIRED', 400, 'Use the link from your password reset email.');
      }
      return user;
    },

    async setPassword(userId, password) {
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) throw new AppError('VALIDATION_ERROR', 400, error.message);
    },

    // Supabase sends the confirmation to the new address; nothing changes until it is clicked.
    async requestEmailChange(token, email, redirectTo) {
      const response = await fetch(`${config.supabaseUrl}/auth/v1/user?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: 'PUT',
        headers: { apikey: config.supabaseAnonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        if (/already|exists/i.test(body.msg ?? body.message ?? '')) throw new AppError('EMAIL_EXISTS', 409, 'That email is already in use.');
        throw new AppError('VALIDATION_ERROR', 400, body.msg ?? 'The email could not be changed.');
      }
    },

    async deleteUser(userId) {
      await admin.auth.admin.deleteUser(userId);
    },

    // used only by scripts/create-admin.js
    async createVerifiedUser(email, password) {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw new Error(error.message);
      return { userId: data.user.id };
    },
  };
}
