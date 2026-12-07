// Collector review by the admin, and the collector's own work.
import * as collectors from '../repositories/collector.repository.js';
import * as orders from '../repositories/order.repository.js';
import * as places from '../repositories/location.repository.js';
import * as routes from '../repositories/route.repository.js';
import { audit } from '../repositories/user.repository.js';
import { todayInIndia } from '../utils/dateTime.js';
import { invalid, invalidState, notFound } from '../utils/errors.js';

export const ACTIVE = ['ASSIGNED', 'ROUTE_PLANNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'];
const CLOSED = ['DELIVERED', 'REJECTED', 'CANCELLED'];
const NEXT = { ASSIGNED: 'PICKED_UP', ROUTE_PLANNED: 'PICKED_UP', PICKED_UP: 'OUT_FOR_DELIVERY', OUT_FOR_DELIVERY: 'DELIVERED' };

async function record(db, row) {
  const open = (await collectors.openOrders(db)).find((o) => o.collector_id === row.id);
  const load = await orders.dayLoad(db, row.id, todayInIndia());
  return collectors.toApi(row, { assignedOrders: open?.orders ?? 0, assignedTiffins: load.tiffins });
}

export async function list(db) {
  const result = [];
  for (const row of await collectors.all(db)) result.push(await record(db, row));
  return result;
}

async function review(db, admin, id, action, details, work) {
  await db.tx(async (t) => {
    const collector = await collectors.lock(t, id);
    if (!collector) throw notFound('Collector');
    await work(t, collector);
    await audit(t, admin.public_id, action, 'collector', id, details);
  });
  return record(db, await collectors.find(db, id));
}

export const approve = (db, admin, id, { start_location_id, capacity }) =>
  review(db, admin, id, 'COLLECTOR_APPROVED', { start_location_id, capacity }, async (t, collector) => {
    if (collector.suspended) throw invalidState('Reactivate this collector first.');
    const start = await places.find(t, start_location_id);
    if (!start || start.owner_id !== null) throw invalid('start_location_id: choose a shared network location');
    const { peak } = await collectors.peakLoad(t, id, todayInIndia());
    if (capacity < peak) throw invalidState(`Capacity cannot be below the ${peak} tiffins already assigned on one day.`);
    await collectors.approve(t, id, start_location_id, capacity, collector.approval_status === 'APPROVED');
  });

export const reject = (db, admin, id, reason) =>
  review(db, admin, id, 'COLLECTOR_REJECTED', { reason }, async (t, collector) => {
    if (collector.approval_status !== 'PENDING') throw invalidState('Only a pending registration can be rejected.');
    await collectors.reject(t, id, reason);
  });

export const suspend = (db, admin, id) =>
  review(db, admin, id, 'COLLECTOR_SUSPENDED', {}, async (t, collector) => {
    if (collector.approval_status !== 'APPROVED' || collector.suspended) throw invalidState('Only an approved collector can be suspended.');
    await collectors.setSuspended(t, id, true);
  });

export const reactivate = (db, admin, id) =>
  review(db, admin, id, 'COLLECTOR_REACTIVATED', {}, async (t, collector) => {
    if (!collector.suspended) throw invalidState('This collector is not suspended.');
    await collectors.setSuspended(t, id, false);
  });

// ---------- the collector's own view ----------
const shape = (db, rows) => orders.toApi(db, rows, 'collector');

export async function dashboard(db, user) {
  const own = await db.one('select * from collectors where user_id = $1', [user.public_id]);
  if (!own) throw notFound('Collector');
  const approved = own.approval_status === 'APPROVED' && !own.suspended;
  const today = todayInIndia();
  const mine = approved ? await orders.byCollector(db, own.id, [...ACTIVE, 'DELIVERED']) : [];
  const load = approved ? await orders.dayLoad(db, own.id, today) : { tiffins: 0 };
  return {
    approval_status: own.suspended ? 'SUSPENDED' : own.approval_status,
    rejection_reason: own.rejection_reason,
    capacity: own.capacity,
    available: own.available,
    assigned_orders: mine.filter((o) => ACTIVE.includes(o.status)).length,
    remaining_capacity: Math.max(0, own.capacity - load.tiffins),
    active_deliveries: mine.filter((o) => ['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status)).length,
    completed_deliveries: mine.filter((o) => o.status === 'DELIVERED').length,
    today: await shape(db, mine.filter((o) => o.delivery_date === today && ACTIVE.includes(o.status))),
  };
}

export const assignments = async (db, collector) => shape(db, await orders.byCollector(db, collector.id, ACTIVE));
export const history = async (db, collector) => shape(db, await orders.byCollector(db, collector.id, CLOSED));

export async function assignment(db, collector, id) {
  const row = await orders.find(db, id);
  if (!row || row.collector_id !== collector.id) throw notFound('Order');
  return (await shape(db, [row]))[0];
}

export async function updateStatus(db, user, collector, id, { status, notes }) {
  await db.tx(async (t) => {
    const order = await orders.lock(t, id);
    if (!order || order.collector_id !== collector.id) throw notFound('Order');
    if (NEXT[order.status] !== status) throw invalidState(`An order that is ${order.status} cannot become ${status}.`);
    await orders.setStatus(t, order, status, user.public_id, notes);
  });
  return assignment(db, collector, id);
}

export async function route(db, collector) {
  const today = todayInIndia();
  const planned = await routes.currentForCollector(db, collector.id, today);
  const active = await orders.byCollector(db, collector.id, ACTIVE);
  const ids = new Set([
    collector.start_location_id,
    ...active.flatMap((o) => [o.pickup_location_id, o.destination_location_id]),
    ...(planned?.stops.map((s) => s.location_id) ?? []),
  ].filter(Boolean));
  const wanted = [...ids];
  return {
    route: planned,
    start_location_id: collector.start_location_id,
    locations: await places.byIds(db, wanted),
    edges: await places.edgesBetween(db, wanted),
  };
}
