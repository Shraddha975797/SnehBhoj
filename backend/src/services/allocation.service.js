// The admin chooses the collector. Capacity is counted in tiffin boxes per delivery day.
import * as orders from '../repositories/order.repository.js';
import * as collectors from '../repositories/collector.repository.js';
import { audit } from '../repositories/user.repository.js';
import { loadGraph, reachable } from './network.service.js';
import { invalidState, notConnected, notEligible, notFound } from '../utils/errors.js';

const MESSAGES = {
  NOT_APPROVED: 'The collector is not approved.',
  SUSPENDED: 'The collector is suspended.',
  UNAVAILABLE: 'The collector is not available.',
  NO_START: 'The collector has no starting location.',
  NO_CAPACITY: 'The collector does not have enough capacity for that day.',
  ORDER_STATE: 'The order is not approved and waiting for a collector.',
  ALREADY_ASSIGNED: 'The order is already assigned to this collector.',
  NOT_CONNECTED: 'The pickup or destination cannot be reached from the collector’s starting location.',
};

// `collector` is a joined collector row; `load` its day load without this order.
function reasonsFor(collector, order, load, graph) {
  const reasons = [];
  if (collector.approval_status !== 'APPROVED') reasons.push('NOT_APPROVED');
  if (collector.suspended || collector.account_status !== 'ACTIVE') reasons.push('SUSPENDED');
  if (!collector.available) reasons.push('UNAVAILABLE');
  if (!collector.start_location_id) reasons.push('NO_START');
  if (load.tiffins + order.quantity > collector.capacity) reasons.push('NO_CAPACITY');
  // APPROVED orders can be assigned; ASSIGNED ones can be moved to a different collector
  if (!['APPROVED', 'ASSIGNED'].includes(order.status)) reasons.push('ORDER_STATE');
  if (order.collector_id === collector.id) reasons.push('ALREADY_ASSIGNED');
  if (collector.start_location_id && !reachable(graph, collector.start_location_id, [order.pickup_location_id, order.destination_location_id])) {
    reasons.push('NOT_CONNECTED');
  }
  return reasons;
}

export async function eligibleCollectors(db, orderId) {
  const order = await orders.find(db, orderId);
  if (!order) throw notFound('Order');
  const graph = await loadGraph(db);
  const result = [];
  for (const collector of await collectors.all(db)) {
    if (collector.approval_status !== 'APPROVED') continue;
    const load = await orders.dayLoad(db, collector.id, order.delivery_date, order.id);
    const reasons = reasonsFor(collector, order, load, graph);
    result.push({
      ...collectors.toApi(collector, { assignedOrders: load.orders, assignedTiffins: load.tiffins }),
      eligible: reasons.length === 0,
      reasons,
    });
  }
  return result;
}

export async function assign(db, admin, orderId, collectorId) {
  await db.tx(async (t) => {
    // Locks first (order, then collector). A second request for the same collector waits here,
    // then sees the first one's tiffins, so two assignments can never exceed capacity together.
    const order = await orders.lock(t, orderId);
    if (!order) throw notFound('Order');
    if (!(await collectors.lock(t, collectorId))) throw notFound('Collector');
    const collector = await collectors.find(t, collectorId);

    const load = await orders.dayLoad(t, collectorId, order.delivery_date, order.id);
    const reasons = reasonsFor(collector, order, load, await loadGraph(t));
    if (reasons.includes('ORDER_STATE') || reasons.includes('ALREADY_ASSIGNED')) {
      throw invalidState(MESSAGES[reasons.includes('ORDER_STATE') ? 'ORDER_STATE' : 'ALREADY_ASSIGNED']);
    }
    if (reasons.length === 1 && reasons[0] === 'NOT_CONNECTED') throw notConnected(MESSAGES.NOT_CONNECTED);
    if (reasons.length) throw notEligible(reasons.map((r) => MESSAGES[r]).join(' '));

    // reassignment: close the old assignment so only one is ever active
    await t.rows('update collector_assignments set active = false, reassigned_at = now() where order_id = $1 and active', [orderId]);
    await t.rows('insert into collector_assignments (order_id, collector_id, assigned_by) values ($1,$2,$3)', [orderId, collectorId, admin.public_id]);
    await t.rows('update tiffin_orders set collector_id = $2, estimated_arrival = null, stop_sequence = null where id = $1', [orderId, collectorId]);
    await orders.setStatus(t, order, 'ASSIGNED', admin.public_id, order.collector_id ? 'reassigned' : '');
    await audit(t, admin.public_id, order.collector_id ? 'COLLECTOR_REASSIGNED' : 'COLLECTOR_ASSIGNED', 'order', orderId, { collector_id: collectorId, previous: order.collector_id });
  });
  return (await orders.toApi(db, [await orders.find(db, orderId)], 'admin'))[0];
}
