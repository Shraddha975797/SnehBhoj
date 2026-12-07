// Environment settings. Secrets live only in the backend's environment, never in the repository.
import 'dotenv/config';

export function loadConfig(env = process.env) {
  const required = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'FRONTEND_URL'];
  const missing = required.filter((name) => !env[name]);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);

  // one or more exact origins, comma separated; the first is used in email links
  const origins = env.FRONTEND_URL.split(',').map((value) => value.trim().replace(/\/+$/, '')).filter(Boolean);

  return {
    port: Number(env.PORT ?? 5000),
    production: env.NODE_ENV === 'production',
    databaseUrl: env.DATABASE_URL,
    databaseCaCert: env.DATABASE_CA_CERT || null,
    supabaseUrl: env.SUPABASE_URL.replace(/\/+$/, ''),
    supabaseAnonKey: env.SUPABASE_ANON_KEY,
    supabaseServiceKey: env.SUPABASE_SERVICE_ROLE_KEY,
    frontendOrigins: origins,
    frontendUrl: origins[0],
    authRateLimit: Number(env.AUTH_RATE_LIMIT ?? 20),
  };
}
