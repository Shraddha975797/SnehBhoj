const SELECT = `
  select o.*,
         p.name as pickup_name, p.type as pickup_type, p.owner_id as pickup_owner, p.lat as pickup_lat, p.lng as pickup_lng,
         d.name as dest_name, d.type as dest_type, d.owner_id as dest_owner, d.lat as dest_lat, d.lng as dest_lng,
         cu.full_name as customer_name, cu.phone as customer_phone, cu.email as customer_email,
         co.full_name as collector_name, co.phone as collector_phone
  from tiffin_orders o
  join locations p on p.id = o.pickup_location_id
  join locations d on d.id = o.destination_location_id
  join profiles cu on cu.public_id = o.customer_id
  left join collectors c on c.id = o.collector_id
  left join profiles co on co.public_id = c.user_id`;

export const all = (db) => db.rows(`${SELECT} order by o.id desc`);
export const byCustomer = (db, customerId) => db.rows(`${SELECT} where o.customer_id = $1 order by o.id desc`, [customerId]);
export const byCollector = (db, collectorId, statuses) =>
  db.rows(`${SELECT} where o.collector_id = $1 and o.status = any($2::text[]) order by o.delivery_date, o.deadline_time, o.id`, [collectorId, statuses]);
export const find = (db, id) => db.one(`${SELECT} where o.id = $1`, [id]);

// locks the row until the transaction ends
export const lock = (db, id) => db.one('select * from tiffin_orders where id = $1 for update', [id]);
export const lockMany = (db, ids) => db.rows('select * from tiffin_orders where id = any($1::int[]) order by id for update', [ids]);

export const insert = (db, customerId, o) =>
  db.one(
    `insert into tiffin_orders (customer_id, pickup_location_id, destination_location_id, quantity, delivery_date, preferred_time, deadline_time, instructions)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
    [customerId, o.pickup_location_id, o.destination_location_id, o.quantity, o.delivery_date, o.preferred_time, o.deadline_time, o.instructions],
  );

export const recordStatus = (db, orderId, previous, next, actorId, notes = '') =>
  db.rows('insert into delivery_status_history (order_id, previous_status, new_status, changed_by, notes) values ($1,$2,$3,$4,$5)', [orderId, previous, next, actorId, notes]);

export const setStatus = async (db, order, status, actorId, notes = '') => {
  await db.rows('update tiffin_orders set status = $2 where id = $1', [order.id, status]);
  await recordStatus(db, order.id, order.status, status, actorId, notes);
};

// Tiffin boxes (and orders) a collector holds on one day. Delivered orders still count;
// cancelled and rejected ones do not.
export const dayLoad = (db, collectorId, date, exceptOrderId = 0) =>
  db.one(
    `select coalesce(sum(quantity), 0)::int as tiffins, count(*)::int as orders from tiffin_orders
     where collector_id = $1 and delivery_date = $2 and status not in ('CANCELLED', 'REJECTED') and id <> $3`,
    [collectorId, date, exceptOrderId],
  );

async function histories(db, ids) {
  const rows = ids.length
    ? await db.rows(
        `select h.order_id, h.new_status, h.changed_at, p.role from delivery_status_history h
         join profiles p on p.public_id = h.changed_by where h.order_id = any($1::int[]) order by h.changed_at, h.id`,
        [ids],
      )
    : [];
  const byOrder = {};
  for (const row of rows) (byOrder[row.order_id] ??= []).push({ status: row.new_status, at: row.changed_at, by_role: row.role });
  return byOrder;
}

// Shapes rows for one audience. Only an admin sees a customer's email.
export async function toApi(db, rows, viewer) {
  const history = await histories(db, rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id,
    customer_id: r.customer_id,
    pickup_location_id: r.pickup_location_id,
    destination_location_id: r.destination_location_id,
    quantity: r.quantity,
    delivery_date: r.delivery_date,
    preferred_time: r.preferred_time,
    deadline_time: r.deadline_time,
    instructions: r.instructions,
    status: r.status,
    created_at: r.created_at,
    approved_at: r.approved_at,
    rejection_reason: r.rejection_reason,
    collector_id: r.collector_id,
    estimated_arrival: r.estimated_arrival,
    stop_sequence: r.stop_sequence,
    pickup: { id: r.pickup_location_id, name: r.pickup_name, type: r.pickup_type, owner_id: r.pickup_owner, lat: r.pickup_lat, lng: r.pickup_lng },
    destination: { id: r.destination_location_id, name: r.dest_name, type: r.dest_type, owner_id: r.dest_owner, lat: r.dest_lat, lng: r.dest_lng },
    customer: { id: r.customer_id, full_name: r.customer_name, phone: r.customer_phone, ...(viewer === 'admin' && { email: r.customer_email }) },
    collector: r.collector_id ? { id: r.collector_id, full_name: r.collector_name, phone: r.collector_phone } : null,
    history: history[r.id] ?? [],
    can_cancel: viewer === 'customer' && r.status === 'PENDING_APPROVAL',
    can_reassign: viewer === 'admin' && r.status === 'ASSIGNED',
  }));
}
