import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer, PASSWORD } from '../helpers/server.js';

let t;
beforeAll(async () => {
  t = await startTestServer();
}, 120000);
afterAll(() => t?.stop());

const register = (body) => t.api('POST', '/auth/register', { body });

describe('registration and verification', () => {
  it('registers a customer who must verify before logging in', async () => {
    const body = t.details('customer');
    expect((await register(body)).status).toBe(201);

    const early = await t.api('POST', '/auth/login', { body: { email: body.email, password: PASSWORD } });
    expect(early.status).toBe(403);
    expect(early.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    expect((await t.api('POST', '/auth/resend-verification', { body: { email: body.email } })).status).toBe(200);
    const { token_hash } = t.auth.lastMail(body.email, 'signup');
    expect((await t.api('POST', '/auth/verify-email', { body: { token_hash, type: 'signup' } })).status).toBe(200);
    const reused = await t.api('POST', '/auth/verify-email', { body: { token_hash, type: 'signup' } });
    expect(reused.body.error.code).toBe('LINK_EXPIRED');

    const { token, user } = await t.login(body.email);
    expect(user).toMatchObject({ role: 'customer', email: body.email, language: 'en', email_verified: true, account_status: 'ACTIVE' });
    expect(user.phone).toBe(`+91${body.phone}`);
    expect(Number.isInteger(user.id)).toBe(true);
    expect((await t.api('GET', '/auth/me', { token })).body.id).toBe(user.id);
  });

  it('keeps no password in the application database', async () => {
    const columns = await t.db.rows("select column_name from information_schema.columns where table_schema = 'public' and column_name ilike '%password%'");
    expect(columns).toEqual([]);
  });

  it('never lets anyone register as an admin', async () => {
    const response = await register(t.details('customer', { role: 'admin' }));
    expect(response.status).toBe(400);
    const sneaky = await register(t.details('customer', { account_status: 'ACTIVE', email_verified: true, public_id: 1 }));
    expect(sneaky.status).toBe(201);
    const row = await t.db.one("select * from profiles where email like 'customer%' order by public_id desc limit 1");
    expect(row.email_verified).toBe(false);
    expect((await t.db.one("select count(*)::int as n from profiles where role = 'admin'")).n).toBe(0);
  });

  it('makes new collectors pending', async () => {
    const collector = await t.signUp('collector');
    expect(collector.user.collector.approval_status).toBe('PENDING');
    expect((await t.api('GET', '/collector/dashboard', { token: collector.token })).body.approval_status).toBe('PENDING');
    const blocked = await t.api('GET', '/collector/assignments', { token: collector.token });
    expect(blocked.status).toBe(403);
  });

  it('refuses duplicate emails and invalid details', async () => {
    const body = t.details('customer');
    await register(body);
    expect((await register(body)).body.error.code).toBe('EMAIL_EXISTS');
    for (const bad of [{ phone: '12345' }, { email: 'nope' }, { password: 'short' }, { full_name: '' }]) {
      const response = await register(t.details('customer', bad));
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('sessions and passwords', () => {
  it('rejects wrong passwords and missing or false tokens', async () => {
    const person = await t.signUp('customer');
    const wrong = await t.api('POST', '/auth/login', { body: { email: person.email, password: 'Wrong-pass-1' } });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    expect((await t.api('GET', '/auth/me')).body.error.code).toBe('UNAUTHENTICATED');
    expect((await t.api('GET', '/orders/my', { token: 'made-up' })).status).toBe(401);
  });

  it('logs out', async () => {
    const person = await t.signUp('customer');
    await t.api('POST', '/auth/logout', { token: person.token });
    expect((await t.api('GET', '/auth/me', { token: person.token })).status).toBe(401);
  });

  it('resets a password without revealing which emails exist', async () => {
    const person = await t.signUp('customer');
    const known = await t.api('POST', '/auth/forgot-password', { body: { email: person.email } });
    const unknown = await t.api('POST', '/auth/forgot-password', { body: { email: 'nobody@example.test' } });
    expect([known.status, unknown.status]).toEqual([200, 200]);
    expect(known.body).toEqual(unknown.body);

    const { token_hash } = t.auth.lastMail(person.email, 'recovery');
    const reset = await t.api('POST', '/auth/reset-password', { body: { token_hash, type: 'recovery', password: 'Brand-new-456' } });
    expect(reset.status).toBe(200);
    await expect(t.login(person.email)).rejects.toThrow();
    expect((await t.login(person.email, 'Brand-new-456')).user.id).toBe(person.user.id);
  });

  it('updates the profile but never the role or status', async () => {
    const person = await t.signUp('customer');
    const response = await t.api('PUT', '/users/me', { token: person.token, body: { full_name: 'New Name', language: 'hi', role: 'admin', account_status: 'SUSPENDED', email: 'x@y.z' } });
    expect(response.body).toMatchObject({ full_name: 'New Name', language: 'hi', role: 'customer', account_status: 'ACTIVE', email: person.email });
  });
});

describe('HTTP protections', () => {
  it('answers CORS only for the configured frontend', async () => {
    const good = await t.api('GET', '/health').set('Origin', 'http://localhost:5173');
    expect(good.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const bad = await t.api('GET', '/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('uses the error format for bad JSON and unknown endpoints', async () => {
    const broken = await t.api('POST', '/auth/login').set('Content-Type', 'application/json').send('{oops');
    expect(broken.body.error.code).toBe('VALIDATION_ERROR');
    expect((await t.api('GET', '/nothing')).body.error.code).toBe('NOT_FOUND');
  });

  it('turns on Row Level Security for every table', async () => {
    const open = await t.db.rows("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(open).toEqual([]);
  });
});

describe('rate limiting', () => {
  it('slows repeated login attempts', async () => {
    const limited = await startTestServer({ authRateLimit: 3 });
    try {
      const attempt = () => limited.api('POST', '/auth/login', { body: { email: 'a@b.co', password: 'x' } });
      for (let i = 0; i < 3; i += 1) expect((await attempt()).status).toBe(401);
      const blocked = await attempt();
      expect(blocked.status).toBe(429);
      expect(blocked.body.error.code).toBe('RATE_LIMITED');
    } finally {
      await limited.stop();
    }
  }, 120000);
});
