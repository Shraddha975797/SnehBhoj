// Plans each collector's own orders. It NEVER moves an order to another collector.
//
// input : graph, [{ id, name, startLocationId, orders: [{ id, pickup, destination, quantity, deadline }] }]
//         orders in creation sequence; `deadline` in minutes after the run starts
// output: the optimisation result returned by the API (without run id)
import DistanceMatrix from './distanceMatrix.js';
import HashMap from './HashMap.js';
import { nearestNeighbour } from './nearestNeighbour.js';
import { twoOpt } from './twoOpt.js';
import { naiveSequence, routeCost } from './routeMetrics.js';

export class UnreachableError extends Error {
  constructor(locationId, collectorId) {
    super(`Location ${locationId} cannot be reached by collector ${collectorId}`);
    this.name = 'UnreachableError';
    this.locationId = locationId;
    this.collectorId = collectorId;
  }
}

// Turns tasks into the stop list: every place passed through, with arrival times.
function buildStops(start, tasks, matrix) {
  const stops = [{ location_id: start, arrival_min: 0, action: 'START', order_ids: [] }];
  let here = start;
  let time = 0;
  for (const task of tasks) {
    const path = matrix.path(here, task.location);
    for (let i = 1; i < path.length; i += 1) {
      time += matrix.distance(path[i - 1], path[i]);
      if (i < path.length - 1) stops.push({ location_id: path[i], arrival_min: time, action: 'VIA', order_ids: [] });
    }
    const last = stops[stops.length - 1];
    // several orders handled at the same place in a row become one stop
    if (last.location_id === task.location && last.action === task.type) last.order_ids.push(task.orderId);
    else stops.push({ location_id: task.location, arrival_min: time, action: task.type, order_ids: [task.orderId] });
    here = task.location;
  }
  return stops.map((stop, index) => ({ stop_order: index, ...stop }));
}

export function planCollectorRoute(matrix, collector, { useTwoOpt = true } = {}) {
  const { id, startLocationId: start, orders } = collector;
  for (const order of orders) {
    for (const place of [order.pickup, order.destination]) {
      if (!matrix.isReachable(start, place)) throw new UnreachableError(place, id);
    }
  }

  const baseline = naiveSequence(orders);
  const naiveTime = routeCost(start, baseline, matrix);

  const improve = (tasks) => (useTwoOpt ? twoOpt(start, tasks, matrix) : tasks);
  let tasks = improve(nearestNeighbour(start, orders, matrix));
  // The heuristic is not guaranteed to beat the baseline. Never return a longer route.
  if (routeCost(start, tasks, matrix) > naiveTime) tasks = improve(baseline);

  const stops = buildStops(start, tasks, matrix);

  const arrivals = new HashMap();
  const sequence = new HashMap();
  let keyStop = 0;
  for (const stop of stops) {
    if (stop.action !== 'PICKUP' && stop.action !== 'DROP') continue;
    keyStop += 1;
    if (stop.action === 'DROP') {
      for (const orderId of stop.order_ids) {
        arrivals.set(orderId, stop.arrival_min);
        sequence.set(orderId, keyStop);
      }
    }
  }

  const warnings = [];
  let tiffins = 0;
  for (const order of orders) {
    tiffins += order.quantity;
    const arrival = arrivals.get(order.id);
    if (arrival > order.deadline) {
      warnings.push({
        order_id: order.id,
        collector_id: id,
        dest_id: order.destination,
        arrival_min: arrival,
        deadline_min: order.deadline,
        delay_min: arrival - order.deadline,
      });
    }
  }

  return {
    route: {
      collector_id: id,
      collector_name: collector.name,
      start_location_id: start,
      order_ids: orders.map((o) => o.id),
      tiffin_count: tiffins,
      total_time: stops[stops.length - 1].arrival_min,
      naive_time: naiveTime,
      stops,
    },
    warnings,
    perOrder: orders.map((o) => ({ orderId: o.id, arrival: arrivals.get(o.id), stopSequence: sequence.get(o.id) })),
  };
}

export function planRoutes(graph, collectors, options) {
  const matrix = new DistanceMatrix(graph);
  const routes = [];
  const warnings = [];
  const perOrder = [];
  let naive = 0;
  let optimised = 0;
  let orderCount = 0;

  for (const collector of collectors) {
    if (!collector.orders.length) continue;
    const planned = planCollectorRoute(matrix, collector, options);
    routes.push(planned.route);
    warnings.push(...planned.warnings);
    perOrder.push(...planned.perOrder);
    naive += planned.route.naive_time;
    optimised += planned.route.total_time;
    orderCount += collector.orders.length;
  }

  const saved = naive - optimised;
  return {
    summary: {
      naive_time: naive,
      optimized_time: optimised,
      saved_min: saved,
      saved_percent: naive > 0 ? Math.round((saved / naive) * 1000) / 10 : 0,
      collectors_used: routes.length,
      orders_assigned: orderCount,
    },
    routes,
    warnings,
    perOrder,
  };
}
