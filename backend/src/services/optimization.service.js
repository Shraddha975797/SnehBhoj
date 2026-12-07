// Runs the DSA route planner on the admin's assignments and saves the result.
// Everything happens in one transaction: a failure changes nothing.
import * as orders from '../repositories/order.repository.js';
import * as collectorRepo from '../repositories/collector.repository.js';
import * as routes from '../repositories/route.repository.js';
import HashMap from '../dsa/HashMap.js';
import { planRoutes, UnreachableError } from '../dsa/routePlanner.js';
import { loadGraph } from './network.service.js';
import { indiaTimestamp, toMinutes } from '../utils/dateTime.js';
import { AppError, invalid, invalidState, notConnected, notEligible, notFound } from '../utils/errors.js';

const PLANNABLE = ['ASSIGNED', 'ROUTE_PLANNED'];

export async function optimize(db, admin, { date, start_time, use_two_opt, order_ids, collector_ids }) {
  if (!order_ids.length || !collector_ids.length) {
    throw new AppError('NOTHING_TO_OPTIMISE', 400, 'Select at least one assigned order and one collector.');
  }
  if (new Set(order_ids).size !== order_ids.length) throw invalid('order_ids: contains the same order twice');
  if (new Set(collector_ids).size !== collector_ids.length) throw invalid('collector_ids: contains the same collector twice');

  const runId = await db.tx(async (t) => {
    // same lock order as allocation (orders, then collectors) to avoid deadlocks
    const chosen = await orders.lockMany(t, order_ids);
    if (chosen.length !== order_ids.length) throw notFound('One of the orders');
    if ((await collectorRepo.lockMany(t, collector_ids)).length !== collector_ids.length) throw notFound('One of the collectors');

    for (const order of chosen) {
      if (order.delivery_date !== date) throw invalidState(`Order ${order.id} is not for ${date}.`);
      if (!PLANNABLE.includes(order.status) || !order.collector_id) throw invalidState(`Order ${order.id} is not assigned and waiting for a route.`);
      if (!collector_ids.includes(order.collector_id)) throw invalidState(`Order ${order.id} belongs to a collector who was not selected.`);
      const active = await t.one('select collector_id from collector_assignments where order_id = $1 and active', [order.id]);
      if (active?.collector_id !== order.collector_id) throw invalidState(`Order ${order.id} has no matching assignment.`);
    }

    // group each collector's orders with our HashMap, keeping creation sequence
    const inSequence = await t.rows('select id from tiffin_orders where id = any($1::int[]) order by created_at, id', [order_ids]);
    const byId = new HashMap();
    for (const order of chosen) byId.set(order.id, order);
    const grouped = new HashMap();
    for (const { id } of inSequence) {
      const order = byId.get(id);
      if (!grouped.has(order.collector_id)) grouped.set(order.collector_id, []);
      grouped.get(order.collector_id).push({
        id: order.id,
        pickup: order.pickup_location_id,
        destination: order.destination_location_id,
        quantity: order.quantity,
        deadline: toMinutes(order.deadline_time) - toMinutes(start_time),
      });
    }

    const plan = [];
    for (const collectorId of [...collector_ids].sort((a, b) => a - b)) {
      if (!grouped.has(collectorId)) continue; // selected but has nothing to carry
      const collector = await collectorRepo.find(t, collectorId);
      if (collector.approval_status !== 'APPROVED' || collector.suspended || collector.account_status !== 'ACTIVE') {
        throw notEligible(`${collector.full_name} is not an approved, active collector.`);
      }
      if (!collector.available) throw notEligible(`${collector.full_name} is not available.`);
      if (!collector.start_location_id) throw notEligible(`${collector.full_name} has no starting location.`);
      // The collector sees only their newest route, so it must not leave out work already planned,
      // and a day cannot be re-planned from the start point once deliveries are under way.
      const others = await t.rows(
        `select id, status from tiffin_orders where collector_id = $1 and delivery_date = $2
         and status in ('ROUTE_PLANNED', 'PICKED_UP', 'OUT_FOR_DELIVERY') and not (id = any($3::int[])) order by id`,
        [collectorId, date, order_ids],
      );
      if (others.length) {
        const [first] = others;
        throw invalidState(
          first.status === 'ROUTE_PLANNED'
            ? `Include order ${first.id}: it is already on ${collector.full_name}'s route for this day.`
            : `${collector.full_name} has already started delivering on this day.`,
        );
      }
      const load = await orders.dayLoad(t, collectorId, date);
      if (load.tiffins > collector.capacity) throw notEligible(`${collector.full_name} has more tiffins than capacity on ${date}.`);
      plan.push({ id: collectorId, name: collector.full_name, startLocationId: collector.start_location_id, orders: grouped.get(collectorId) });
    }

    let result;
    try {
      result = planRoutes(await loadGraph(t), plan, { useTwoOpt: use_two_opt });
    } catch (error) {
      if (!(error instanceof UnreachableError)) throw error;
      const place = await t.one('select name from locations where id = $1', [error.locationId]);
      throw notConnected(`"${place?.name}" cannot be reached. Check the connections and blocked roads.`);
    }

    const run = await routes.insertRun(t, { date, startTime: start_time, useTwoOpt: use_two_opt, createdBy: admin.public_id, summary: result.summary });
    for (const route of result.routes) await routes.insertRoute(t, run.id, route);
    for (const warning of result.warnings) await routes.insertWarning(t, run.id, warning);

    for (const { orderId, arrival, stopSequence } of result.perOrder) {
      const order = byId.get(orderId);
      await t.rows('update tiffin_orders set estimated_arrival = $2, stop_sequence = $3 where id = $1', [orderId, indiaTimestamp(date, start_time, arrival), stopSequence]);
      if (order.status !== 'ROUTE_PLANNED') await orders.setStatus(t, order, 'ROUTE_PLANNED', admin.public_id);
    }
    return run.id;
  });

  return routes.find(db, runId);
}

export const runs = (db) => routes.list(db);

export async function run(db, id) {
  const found = await routes.find(db, id);
  if (!found) throw notFound('Run');
  return found;
}
