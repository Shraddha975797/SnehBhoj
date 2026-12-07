// Applies database/migrations/*.sql once each, in name order.
//   npm run migrate      (needs DATABASE_URL)
import 'dotenv/config';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDb } from '../src/config/db.js';

export async function migrate(db, directory = fileURLToPath(new URL('../database/migrations', import.meta.url))) {
  await db.rows('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())');
  await db.rows('alter table schema_migrations enable row level security');
  const applied = [];
  for (const name of readdirSync(directory).filter((f) => f.endsWith('.sql')).sort()) {
    if (await db.one('select 1 from schema_migrations where name = $1', [name])) continue;
    await db.tx(async (t) => {
      await t.rows(readFileSync(`${directory}/${name}`, 'utf8'));
      await t.rows('insert into schema_migrations (name) values ($1)', [name]);
    });
    applied.push(name);
  }
  return applied;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first.');
  const db = createDb({ connectionString: process.env.DATABASE_URL, caCert: process.env.DATABASE_CA_CERT || null });
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is already up to date.');
  } finally {
    await db.end();
  }
}
