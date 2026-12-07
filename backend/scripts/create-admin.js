// Creates an administrator. Run it yourself, on a trusted computer; there is no web endpoint for this.
//   npm run create-admin
// It asks for the details. The password is typed, not stored in any file or shown on screen.
import { createPrompt } from './prompt.js';
import { loadConfig } from '../src/config/env.js';
import { createDb } from '../src/config/db.js';
import { createSupabaseAuth } from '../src/config/supabase.js';
import * as users from '../src/repositories/user.repository.js';
import { normalizeIndianMobile } from '../src/utils/phone.js';

const config = loadConfig();
const db = createDb({ connectionString: config.databaseUrl, caCert: config.databaseCaCert });
const auth = createSupabaseAuth(config);
const prompt = createPrompt();
const { ask } = prompt;

try {
  const full_name = await ask('Admin full name: ');
  const email = (await ask('Admin email: ')).toLowerCase();
  const phone = normalizeIndianMobile(await ask('Indian mobile number: '));
  const password = await ask('Password (at least 12 characters): ', { hidden: true });
  if (!full_name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !phone) throw new Error('Name, a valid email and a valid Indian mobile are required.');
  if (password.length < 12) throw new Error('Use at least 12 characters for an admin password.');
  if (await users.findByEmail(db, email)) throw new Error('An account with this email already exists.');

  const { userId } = await auth.createVerifiedUser(email, password);
  try {
    await users.insertProfile(db, { id: userId, full_name, email, phone, role: 'admin', email_verified: true });
  } catch (error) {
    await auth.deleteUser(userId);
    throw error;
  }
  console.log(`Administrator ${email} created.`);
} catch (error) {
  console.error(`Not created: ${error.message}`);
  process.exitCode = 1;
} finally {
  prompt.close();
  await db.end();
}
