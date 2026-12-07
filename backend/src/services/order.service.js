// Order creation, viewing, cancellation and the admin's approval decision.
import * as orders from '../repositories/order.repository.js';
import * as places from '../repositories/location.repository.js';
import { audit } from '../repositories/user.repository.js';
import { loadGraph, reachable } from './network.service.js';
import { todayInIndia } from '../utils/dateTime.js';
import { invalid, invalidState, notConnected, notFound } from '../utils/errors.js';

const shapeOne = async (db, id, viewer) => (await orders.toApi(db, [await orders.find(db, id)], viewer))[0];

export async function create(db, customer, data) {
  if (data.delivery_date < todayInIndia()) throw invalid('delivery_date: choose today or a later date');
  if (data.preferred_time > data.deadline_time) throw invalid('deadline_time: must not be earlier than the preferred time');

  const pickup = await places.find(db, data.pickup_location_id);
  const destination = await places.find(db, data.destination_location_id);
  if (!pickup || pickup.owner_id !== customer.public_id || pickup.type !== 'HOME') {
    throw invalid('pickup_location_id: choose one of your own home locations');
  }
  if (!destination || destination.type !== 'OFFICE' || (destination.owner_id !== null && destination.owner_id !== customer.public_id)) {
    throw invalid('destination_location_id: choose your own office or a shared office');
  }

  const id = await db.tx(async (t) => {
    const order = await orders.insert(t, customer.public_id, data);
    await orders.recordStatus(t, order.id, null, 'PENDING_APPROVAL', customer.public_id);
    return order.id;
  });
  return shapeOne(db, id, 'customer');
}

export const mine = async (db, customer) => orders.toApi(db, await orders.byCustomer(db, customer.public_id), 'customer');

export async function get(db, user, id) {
  const row = await orders.find(db, id);
  // another customer's order looks exactly like a missing one
  if (!row || (user.role === 'customer' && row.customer_id !== user.public_id)) throw notFound('Order');
  return (await orders.toApi(db, [row], user.role))[0];
}

export async function cancel(db, customer, id) {
  await db.tx(async (t) => {
    const order = await orders.lock(t, id);
    if (!order || order.customer_id !== customer.public_id) throw notFound('Order');
    if (order.status !== 'PENDING_APPROVAL') throw invalidState('Only an order awaiting approval can be cancelled.');
    await orders.setStatus(t, order, 'CANCELLED', customer.public_id);
  });
  return shapeOne(db, id, 'customer');
}

export const all = async (db) => orders.toApi(db, await orders.all(db), 'admin');

export async function approve(db, admin, id) {
  await db.tx(async (t) => {
    const order = await orders.lock(t, id);
    if (!order) throw notFound('Order');
    if (order.status !== 'PENDING_APPROVAL') throw invalidState('Only a pending order can be approved.');
    const graph = await loadGraph(t);
    if (!reachable(graph, order.pickup_location_id, [order.destination_location_id])) {
      throw notConnected('The pickup and destination are not connected. Add connections on the network first.');
    }
    await t.rows('update tiffin_orders set approved_at = now() where id = $1', [id]);
    await orders.setStatus(t, order, 'APPROVED', admin.public_id);
    await audit(t, admin.public_id, 'ORDER_APPROVED', 'order', id);
  });
  return shapeOne(db, id, 'admin');
}

export async function reject(db, admin, id, reason) {
  await db.tx(async (t) => {
    const order = await orders.lock(t, id);
    if (!order) throw notFound('Order');
    if (order.status !== 'PENDING_APPROVAL') throw invalidState('Only a pending order can be rejected.');
    await t.rows('update tiffin_orders set rejection_reason = $2 where id = $1', [id, reason]);
    await orders.setStatus(t, order, 'REJECTED', admin.public_id, reason);
    await audit(t, admin.public_id, 'ORDER_REJECTED', 'order', id, { reason });
  });
  return shapeOne(db, id, 'admin');
}
