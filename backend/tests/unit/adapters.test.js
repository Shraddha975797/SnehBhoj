import { describe, it, expect } from 'vitest';
import { PassThrough } from 'node:stream';
import { createPrompt } from '../../scripts/prompt.js';
import { createSupabaseAuth } from '../../src/config/supabase.js';
import { loadConfig } from '../../src/config/env.js';
import { normalizeIndianMobile } from '../../src/utils/phone.js';

describe('admin script prompt', () => {
  it('does not echo a hidden answer', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    let shown = '';
    output.on('data', (chunk) => (shown += chunk));
    const prompt = createPrompt({ input, output });

    const name = prompt.ask('Name: ');
    input.write('Asha\r');
    expect(await name).toBe('Asha');

    const secret = prompt.ask('Password: ', { hidden: true });
    for (const key of 'Very-secret-99') input.write(key);
    input.write('\r');
    expect(await secret).toBe('Very-secret-99');
    prompt.close();

    expect(shown).toContain('Asha');
    expect(shown).toContain('Password: ');
    expect(shown).not.toMatch(/secret/);
  });
});

describe('Supabase adapter when Supabase cannot be reached', () => {
  const auth = createSupabaseAuth({ supabaseUrl: 'http://127.0.0.1:1', supabaseAnonKey: 'anon', supabaseServiceKey: 'service' });

  it('reports an outage, not a wrong password or a logged-out user', async () => {
    await expect(auth.signIn('a@b.co', 'x')).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 503 });
    await expect(auth.getUser('token')).rejects.toMatchObject({ status: 503 });
  }, 60000);
});

describe('settings and phone numbers', () => {
  it('names every missing variable', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL.*SUPABASE_URL.*FRONTEND_URL/);
  });

  it('reads several exact frontend origins', () => {
    const config = loadConfig({ DATABASE_URL: 'd', SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's', FRONTEND_URL: 'https://a.example/, http://localhost:5173' });
    expect(config.frontendOrigins).toEqual(['https://a.example', 'http://localhost:5173']);
    expect(config.supabaseUrl).toBe('https://x.supabase.co');
  });

  it('stores Indian mobiles as +91XXXXXXXXXX', () => {
    expect(normalizeIndianMobile('98765 43210')).toBe('+919876543210');
    expect(normalizeIndianMobile('+91 9876543210')).toBe('+919876543210');
    expect(normalizeIndianMobile('12345')).toBeNull();
    expect(normalizeIndianMobile('1234567890')).toBeNull();
  });
});
