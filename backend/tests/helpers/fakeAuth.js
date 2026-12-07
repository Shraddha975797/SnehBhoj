// A stand-in for Supabase Auth, used by tests and never by the server.
// It keeps accounts in memory and "emails" links into an outbox the test can read.
// It has the same methods as createSupabaseAuth().
import { randomUUID } from 'node:crypto';
import { AppError } from '../../src/utils/errors.js';

export function createFakeAuth(db) {
  const accounts = new Map(); // id -> { email, password, verified }
  const sessions = new Map(); // token -> userId
  const links = new Map(); // token_hash -> { userId, type }
  const outbox = [];

  const byEmail = (email) => [...accounts.entries()].find(([, a]) => a.email === email);
  const session = (userId) => ({ userId, email: accounts.get(userId).email, emailVerified: accounts.get(userId).verified });
  const mail = (userId, type) => {
    const token_hash = randomUUID();
    links.set(token_hash, { userId, type });
    outbox.push({ to: accounts.get(userId).email, type, token_hash });
  };
  const useLink = (params, types) => {
    const link = links.get(params.token_hash);
    if (!link || !types.includes(link.type)) throw new AppError('LINK_EXPIRED', 400, 'This link is invalid or has expired.');
    links.delete(params.token_hash); // single use
    return link.userId;
  };
  const create = async (email, password, verified) => {
    if (byEmail(email)) throw new AppError('EMAIL_EXISTS', 409, 'An account with this email already exists.');
    const id = randomUUID();
    accounts.set(id, { email, password, verified });
    await db.rows('insert into auth.users (id) values ($1)', [id]);
    return id;
  };

  return {
    outbox,
    accounts,
    lastMail: (to, type) => outbox.filter((m) => m.to === to && m.type === type).at(-1),

    async signUp({ email, password }) {
      const userId = await create(email, password, false);
      mail(userId, 'signup');
      return { userId };
    },
    async signIn(email, password) {
      const found = byEmail(email);
      if (!found || found[1].password !== password) throw new AppError('INVALID_CREDENTIALS', 401, 'The email or password is not correct.');
      if (!found[1].verified) throw new AppError('EMAIL_NOT_VERIFIED', 403, 'Verify your email before logging in.');
      const token = `token-${randomUUID()}`;
      sessions.set(token, found[0]);
      return { token, ...session(found[0]) };
    },
    async getUser(token) {
      const userId = sessions.get(token);
      return userId && accounts.has(userId) ? session(userId) : null;
    },
    async signOut(token) {
      sessions.delete(token);
    },
    async resendVerification(email) {
      const found = byEmail(email);
      if (found && !found[1].verified) mail(found[0], 'signup');
    },
    async sendPasswordReset(email) {
      const found = byEmail(email);
      if (found) mail(found[0], 'recovery');
    },
    async confirmEmail(params) {
      const userId = useLink(params, ['signup', 'email_change']);
      accounts.get(userId).verified = true;
      return session(userId);
    },
    async userFromRecoveryLink(params) {
      return session(useLink(params, ['recovery']));
    },
    async setPassword(userId, password) {
      accounts.get(userId).password = password;
    },
    async requestEmailChange() {},
    async deleteUser(userId) {
      accounts.delete(userId);
      await db.rows('delete from auth.users where id = $1', [userId]);
    },
    async createVerifiedUser(email, password) {
      return { userId: await create(email, password, true) };
    },
  };
}
