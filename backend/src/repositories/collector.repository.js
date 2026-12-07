const SELECT = `
  select c.*, p.full_name, p.email, p.phone, p.address, p.area, p.city, p.email_verified, p.account_status,
         l.name as start_name, l.type as start_type
  from collectors c
  join profiles p on p.public_id = c.user_id
  left join locations l on l.id = c.start_location_id`;

export const all = (db) => db.rows(`${SELECT} order by c.id`);
export const find = (db, id) => db.one(`${SELECT} where c.id = $1`, [id]);
export const lock = (db, id) => db.one('select * from collectors where id = $1 for update', [id]);
export const lockMany = (db, ids) => db.rows('select * from collectors where id = any($1::int[]) order by id for update', [ids]);

export const approve = (db, id, startLocationId, capacity, wasApproved) =>
  db.rows(
    `update collectors set approval_status = 'APPROVED', start_location_id = $2, capacity = $3,
       rejection_reason = '', available = case when $4 then available else true end where id = $1`,
    [id, startLocationId, capacity, wasApproved],
  );
export const reject = (db, id, reason) => db.rows("update collectors set approval_status = 'REJECTED', rejection_reason = $2 where id = $1", [id, reason]);
export const setSuspended = (db, id, suspended) => db.rows('update collectors set suspended = $2 where id = $1', [id, suspended]);
export const setAvailable = (db, id, available) => db.rows('update collectors set available = $2 where id = $1', [id, available]);

// the busiest day from today on, used to stop capacity being lowered below existing work
export const peakLoad = (db, id, fromDate) =>
  db.one(
    `select coalesce(max(total), 0)::int as peak from (
       select sum(quantity) as total from tiffin_orders
       where collector_id = $1 and delivery_date >= $2 and status not in ('CANCELLED', 'REJECTED') group by delivery_date) days`,
    [id, fromDate],
  );

export const openOrders = (db) =>
  db.rows(
    `select collector_id, count(*)::int as orders from tiffin_orders
     where status in ('ASSIGNED', 'ROUTE_PLANNED', 'PICKED_UP', 'OUT_FOR_DELIVERY') group by collector_id`,
  );

export const toApi = (c, { assignedOrders, assignedTiffins }) => ({
  id: c.id,
  user_id: c.user_id,
  full_name: c.full_name,
  email: c.email,
  phone: c.phone,
  address: c.address,
  area: c.area,
  city: c.city,
  email_verified: c.email_verified,
  approval_status: c.suspended ? 'SUSPENDED' : c.approval_status,
  capacity: c.capacity,
  available: c.available,
  start_location_id: c.start_location_id,
  start_location: c.start_location_id ? { id: c.start_location_id, name: c.start_name, type: c.start_type } : null,
  start_location_text: c.start_location_text,
  experience: c.experience,
  rejection_reason: c.rejection_reason,
  assigned_orders: assignedOrders,
  assigned_tiffins: assignedTiffins,
  remaining_capacity: Math.max(0, c.capacity - assignedTiffins),
  created_at: c.created_at,
});
