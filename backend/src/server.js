import { loadConfig } from './config/env.js';
import { createDb } from './config/db.js';
import { createSupabaseAuth } from './config/supabase.js';
import { createApp } from './app.js';

const config = loadConfig();
const db = createDb({ connectionString: config.databaseUrl, caCert: config.databaseCaCert });
const app = createApp({ db, auth: createSupabaseAuth(config), config });

const server = app.listen(config.port, () => console.log(`Snehbhoj API listening on port ${config.port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => db.end().then(() => process.exit(0))));
}
