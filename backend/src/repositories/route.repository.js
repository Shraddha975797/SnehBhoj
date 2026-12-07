// Saving and reading optimisation runs.
export async function insertRun(db, { date, startTime, useTwoOpt, createdBy, summary }) {
  return db.one(
    `insert into optimization_runs (delivery_date, start_time, use_two_opt, created_by, naive_time, optimized_time, saved_min, saved_percent, collectors_used, orders_assigned)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id, created_at`,
    [date, startTime, useTwoOpt, createdBy, summary.naive_time, summary.optimized_time, summary.saved_min, summary.saved_percent, summary.collectors_used, summary.orders_assigned],
  );
}

export async function insertRoute(db, runId, route) {
  const { id: routeId } = await db.one(
    `insert into optimized_routes (run_id, collector_id, collector_name, start_location_id, total_time, naive_time, tiffin_count)
     values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [runId, route.collector_id, route.collector_name, route.start_location_id, route.total_time, route.naive_time, route.tiffin_count],
  );
  for (const [position, orderId] of route.order_ids.entries()) {
    await db.rows('insert into route_orders (route_id, order_id, position) values ($1,$2,$3)', [routeId, orderId, position]);
  }
  for (const stop of route.stops) {
    const { id: stopId } = await db.one(
      'insert into route_stops (route_id, stop_order, location_id, action, arrival_min) values ($1,$2,$3,$4,$5) returning id',
      [routeId, stop.stop_order, stop.location_id, stop.action, stop.arrival_min],
    );
    for (const [position, orderId] of stop.order_ids.entries()) {
      await db.rows('insert into route_stop_orders (stop_id, order_id, position) values ($1,$2,$3)', [stopId, orderId, position]);
    }
  }
}

export const insertWarning = (db, runId, w) =>
  db.rows('insert into run_warnings (run_id, order_id, collector_id, dest_id, arrival_min, deadline_min, delay_min) values ($1,$2,$3,$4,$5,$6,$7)', [
    runId, w.order_id, w.collector_id, w.dest_id, w.arrival_min, w.deadline_min, w.delay_min,
  ]);

export const list = (db) =>
  db.rows(
    `select r.id, r.created_at, r.delivery_date, r.naive_time, r.optimized_time, r.saved_min, r.saved_percent,
            r.collectors_used as collector_count,
            (select coalesce(sum(tiffin_count), 0)::int from optimized_routes o where o.run_id = r.id) as tiffin_count
     from optimization_runs r order by r.id desc`,
  );

async function loadRoute(db, route) {
  const orders = await db.rows('select order_id from route_orders where route_id = $1 order by position', [route.id]);
  const stops = await db.rows(
    `select s.stop_order, s.location_id, s.action, s.arrival_min,
            coalesce(array_agg(o.order_id order by o.position) filter (where o.order_id is not null), '{}') as order_ids
     from route_stops s left join route_stop_orders o on o.stop_id = s.id
     where s.route_id = $1 group by s.id order by s.stop_order`,
    [route.id],
  );
  return {
    collector_id: route.collector_id,
    collector_name: route.collector_name,
    start_location_id: route.start_location_id,
    order_ids: orders.map((o) => o.order_id),
    tiffin_count: route.tiffin_count,
    total_time: route.total_time,
    naive_time: route.naive_time,
    stops,
  };
}

export async function find(db, id) {
  const run = await db.one('select * from optimization_runs where id = $1', [id]);
  if (!run) return null;
  const routes = [];
  for (const route of await db.rows('select * from optimized_routes where run_id = $1 order by id', [id])) {
    routes.push(await loadRoute(db, route));
  }
  const warnings = await db.rows('select order_id, collector_id, dest_id, arrival_min, deadline_min, delay_min from run_warnings where run_id = $1 order by id', [id]);
  return {
    run_id: run.id,
    created_at: run.created_at,
    delivery_date: run.delivery_date,
    start_time: run.start_time,
    summary: {
      naive_time: run.naive_time,
      optimized_time: run.optimized_time,
      saved_min: run.saved_min,
      saved_percent: run.saved_percent,
      collectors_used: run.collectors_used,
      orders_assigned: run.orders_assigned,
    },
    routes,
    warnings,
  };
}

// The collector's newest route for today, otherwise for the next planned day.
export async function currentForCollector(db, collectorId, today) {
  const route = await db.one(
    `select o.* from optimized_routes o join optimization_runs r on r.id = o.run_id
     where o.collector_id = $1 and r.delivery_date >= $2 order by r.delivery_date, r.id desc limit 1`,
    [collectorId, today],
  );
  return route ? loadRoute(db, route) : null;
}
