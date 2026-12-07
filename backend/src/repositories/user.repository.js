export const findByAuthId = (db, authId) => db.one('select * from profiles where id = $1', [authId]);
export const findByPublicId = (db, publicId) => db.one('select * from profiles where public_id = $1', [publicId]);
export const findByEmail = (db, email) => db.one('select * from profiles where lower(email) = lower($1)', [email]);
export const findCollectorByUser = (db, publicId) => db.one('select * from collectors where user_id = $1', [publicId]);

// Supabase is the source of truth for the email address and whether it is confirmed.
export async function syncFromAuth(db, profile, session) {
  const email = session.email ?? profile.email;
  if (profile.email_verified === session.emailVerified && profile.email === email) return;
  await db.rows('update profiles set email_verified = $2, email = $3 where id = $1', [profile.id, session.emailVerified, email]);
  profile.email_verified = session.emailVerified;
  profile.email = email;
}

export const insertProfile = (db, p) =>
  db.one(
    `insert into profiles (id, full_name, email, phone, role, address, area, city, delivery_notes, language, email_verified)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
    [p.id, p.full_name, p.email, p.phone, p.role, p.address ?? '', p.area ?? '', p.city ?? '', p.delivery_notes ?? '', p.language ?? 'en', p.email_verified ?? false],
  );

export const insertCollector = (db, userId, c) =>
  db.one('insert into collectors (user_id, capacity, start_location_text, experience) values ($1,$2,$3,$4) returning *', [
    userId, c.capacity, c.start_location_text, c.experience,
  ]);

const EDITABLE = ['full_name', 'phone', 'address', 'area', 'city', 'delivery_notes', 'language'];
export async function updateProfile(db, publicId, changes) {
  const keys = EDITABLE.filter((key) => changes[key] !== undefined); // column names come from this list only
  if (keys.length) {
    const sets = keys.map((key, i) => `${key} = $${i + 2}`).join(', ');
    await db.rows(`update profiles set ${sets} where public_id = $1`, [publicId, ...keys.map((k) => changes[k])]);
  }
  return findByPublicId(db, publicId);
}

export const audit = (db, actorId, action, entity, entityId, details = {}) =>
  db.rows('insert into audit_log (actor_id, action, entity, entity_id, details) values ($1,$2,$3,$4,$5)', [actorId, action, entity, entityId, details]);

// The user object the frontend expects.
export async function toApiUser(db, p) {
  const user = {
    id: p.public_id,
    role: p.role,
    full_name: p.full_name,
    email: p.email,
    phone: p.phone,
    address: p.address,
    area: p.area,
    city: p.city,
    delivery_notes: p.delivery_notes,
    language: p.language,
    email_verified: p.email_verified,
    account_status: p.account_status,
  };
  if (p.role === 'collector') {
    const c = await findCollectorByUser(db, p.public_id);
    if (c) {
      user.collector = {
        id: c.id,
        approval_status: c.suspended ? 'SUSPENDED' : c.approval_status,
        capacity: c.capacity,
        available: c.available,
        start_location_id: c.start_location_id,
        rejection_reason: c.rejection_reason,
      };
    }
  }
  return user;
}
