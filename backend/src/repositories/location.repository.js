const LOCATION = 'id, name, type, owner_id, lat, lng';
const EDGE = 'id, from_id, to_id, time_min, mode, blocked';

export const all = (db) => db.rows(`select ${LOCATION} from locations order by id`);
export const ownedBy = (db, ownerId) => db.rows(`select ${LOCATION} from locations where owner_id = $1 order by id`, [ownerId]);
export const availableTo = (db, ownerId) =>
  db.rows(`select ${LOCATION} from locations where owner_id = $1 or (owner_id is null and type = 'OFFICE') order by id`, [ownerId]);
export const byIds = (db, ids) => db.rows(`select ${LOCATION} from locations where id = any($1::int[]) order by id`, [ids]);
export const find = (db, id) => db.one(`select ${LOCATION} from locations where id = $1`, [id]);

export const nameTaken = async (db, ownerId, name, exceptId = 0) =>
  Boolean(await db.one('select 1 from locations where coalesce(owner_id, 0) = coalesce($1::int, 0) and lower(name) = lower($2) and id <> $3', [ownerId, name, exceptId]));

export const insert = (db, { name, type, owner_id, lat, lng }) =>
  db.one(`insert into locations (name, type, owner_id, lat, lng) values ($1,$2,$3,$4,$5) returning ${LOCATION}`, [name, type, owner_id, lat, lng]);
export const update = (db, id, { name, type, lat, lng }) =>
  db.one(`update locations set name = $2, type = $3, lat = $4, lng = $5 where id = $1 returning ${LOCATION}`, [id, name, type, lat, lng]);
export const remove = (db, id) => db.rows('delete from locations where id = $1', [id]);

export const inUse = async (db, id) =>
  Boolean(
    await db.one(
      `select 1 where exists (select 1 from tiffin_orders where pickup_location_id = $1 or destination_location_id = $1)
                 or exists (select 1 from collectors where start_location_id = $1)
                 or exists (select 1 from route_stops where location_id = $1)`,
      [id],
    ),
  );

// ---------- connections ----------
export const edges = (db) => db.rows(`select ${EDGE} from edges order by id`);
export const edgesBetween = (db, ids) => db.rows(`select ${EDGE} from edges where from_id = any($1::int[]) and to_id = any($1::int[]) order by id`, [ids]);
export const findEdge = (db, id) => db.one(`select ${EDGE} from edges where id = $1`, [id]);
export const pairTaken = async (db, a, b, exceptId = 0) =>
  Boolean(await db.one('select 1 from edges where from_id = least($1::int,$2::int) and to_id = greatest($1::int,$2::int) and id <> $3', [a, b, exceptId]));

// stored with the lower id first, so A-B and B-A are the same row
export const insertEdge = (db, e) =>
  db.one(`insert into edges (from_id, to_id, time_min, mode, blocked) values (least($1::int,$2::int), greatest($1::int,$2::int), $3,$4,$5) returning ${EDGE}`, [
    e.from_id, e.to_id, e.time_min, e.mode, e.blocked,
  ]);
export const updateEdge = (db, id, e) =>
  db.one(`update edges set from_id = least($2::int,$3::int), to_id = greatest($2::int,$3::int), time_min = $4, mode = $5, blocked = $6 where id = $1 returning ${EDGE}`, [
    id, e.from_id, e.to_id, e.time_min, e.mode, e.blocked,
  ]);
export const removeEdge = (db, id) => db.rows('delete from edges where id = $1', [id]);
