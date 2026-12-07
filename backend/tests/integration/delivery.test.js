import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer, setUpWorld } from '../helpers/server.js';

let t;
let world;
let customer;
beforeAll(async () => {
  t = await startTestServer();
  world = await setUpWorld(t);
  customer = await world.customer();
}, 120000);
afterAll(() => t?.stop());

// every test works on its own day so capacity does not carry over
let day = 0;
const nextDay = () => `2099-07-${String((day += 1)).padStart(2, '0')}`;
const eligible = async (orderId) => (await t.api('GET', `/admin/orders/${orderId}/eligible-collectors`, { token: world.admin.token })).body;
const statusOf = async (id) => (await t.db.one('select status from tiffin_orders where id = $1', [id])).status;

describe('collector approval', () => {
  it('approves, suspends, reactivates and rejects', async () => {
    const pending = await world.collector({ approve: false });
    const act = (action, body) => t.api('POST', `/admin/collectors/${pending.id}/${action}`, { token: world.admin.token, body });
    expect((await act('suspend')).body.error.code).toBe('INVALID_STATE');
    expect((await act('approve', { start_location_id: customer.home.id, capacity: 5 })).status).toBe(400); // not a shared place
    const approved = await act('approve', { start_location_id: world.depot.id, capacity: 5 });
    expect(approved.body).toMatchObject({ id: pending.id, approval_status: 'APPROVED', capacity: 5, available: true, start_location: { id: world.depot.id } });
    expect((await act('reject', { reason: 'no' })).body.error.code).toBe('INVALID_STATE');
    expect((await act('suspend')).body.approval_status).toBe('SUSPENDED');
    expect((await t.api('GET', '/collector/assignments', { token: pending.token })).status).toBe(403);
    expect((await act('reactivate')).body.approval_status).toBe('APPROVED');

    const other = await world.collector({ approve: false });
    const rejected = await t.api('POST', `/admin/collectors/${other.id}/reject`, { token: world.admin.token, body: { reason: 'Incomplete' } });
    expect(rejected.body).toMatchObject({ approval_status: 'REJECTED', rejection_reason: 'Incomplete' });
  });
});

describe('allocation and capacity', () => {
  it('counts tiffin boxes per day, not orders', async () => {
    const date = nextDay();
    const collector = await world.collector({ capacity: 5 });
    const big = await world.order(customer, { delivery_date: date, quantity: 3 });
    const medium = await world.order(customer, { delivery_date: date, quantity: 3 });
    const small = await world.order(customer, { delivery_date: date, quantity: 2 });
    const otherDay = await world.order(customer, { delivery_date: nextDay(), quantity: 5 });

    expect((await world.assign(big.id, collector.id)).body).toMatchObject({ status: 'ASSIGNED', collector: { id: collector.id }, can_reassign: true });
    const record = (await eligible(medium.id)).find((c) => c.id === collector.id);
    expect(record).toMatchObject({ capacity: 5, assigned_tiffins: 3, remaining_capacity: 2, eligible: false, reasons: ['NO_CAPACITY'] });
    expect((await world.assign(medium.id, collector.id)).body.error.code).toBe('NOT_ELIGIBLE');
    expect((await world.assign(small.id, collector.id)).status).toBe(200);
    expect((await world.assign(otherDay.id, collector.id)).status).toBe(200);
  });

  it('keeps delivered tiffins in that day’s total', async () => {
    const date = nextDay();
    const collector = await world.collector({ capacity: 3 });
    const first = await world.order(customer, { delivery_date: date, quantity: 3 });
    await world.assign(first.id, collector.id);
    for (const status of ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
      await t.api('PUT', `/collector/assignments/${first.id}/status`, { token: collector.token, body: { status } });
    }
    expect(await statusOf(first.id)).toBe('DELIVERED');
    const second = await world.order(customer, { delivery_date: date });
    expect((await world.assign(second.id, collector.id)).body.error.code).toBe('NOT_ELIGIBLE');
  });

  it('reassigns without counting an order twice', async () => {
    const date = nextDay();
    const first = await world.collector({ capacity: 2 });
    const second = await world.collector({ capacity: 2 });
    const order = await world.order(customer, { delivery_date: date, quantity: 2 });
    await world.assign(order.id, first.id);
    expect((await world.assign(order.id, first.id)).body.error.code).toBe('INVALID_STATE');
    expect((await world.assign(order.id, second.id)).body.collector.id).toBe(second.id);

    const next = await world.order(customer, { delivery_date: date, quantity: 2 });
    const list = await eligible(next.id);
    expect(list.find((c) => c.id === first.id).assigned_tiffins).toBe(0);
    expect(list.find((c) => c.id === second.id).assigned_tiffins).toBe(2);
    const rows = await t.db.rows('select collector_id, active from collector_assignments where order_id = $1 order by id', [order.id]);
    expect(rows).toEqual([{ collector_id: first.id, active: false }, { collector_id: second.id, active: true }]);
    // the old collector can no longer see it
    expect((await t.api('GET', `/collector/assignments/${order.id}`, { token: first.token })).status).toBe(404);
  });

  it('refuses unapproved, suspended, unavailable and unreachable collectors', async () => {
    const date = nextDay();
    const order = await world.order(customer, { delivery_date: date });
    const pending = await world.collector({ approve: false });
    const suspended = await world.collector();
    await t.api('POST', `/admin/collectors/${suspended.id}/suspend`, { token: world.admin.token });
    const away = await world.collector();
    await t.api('PUT', '/collector/availability', { token: away.token, body: { available: false } });
    const island = await world.place('Island depot', 'STATION');
    const stranded = await world.collector({ start: island.id });

    for (const who of [pending, suspended, away]) {
      expect((await world.assign(order.id, who.id)).body.error.code).toBe('NOT_ELIGIBLE');
    }
    expect((await world.assign(order.id, stranded.id)).body.error.code).toBe('NOT_CONNECTED');
    const list = await eligible(order.id);
    expect(list.find((c) => c.id === away.id).reasons).toEqual(['UNAVAILABLE']);
    expect(list.find((c) => c.id === stranded.id).reasons).toEqual(['NOT_CONNECTED']);
    expect(list.find((c) => c.id === suspended.id).reasons).toContain('SUSPENDED');
    expect(list.find((c) => c.id === pending.id)).toBeUndefined();

    const unapproved = await world.order(customer, { delivery_date: date }, { approve: false });
    const ok = await world.collector();
    expect((await world.assign(unapproved.id, ok.id)).body.error.code).toBe('INVALID_STATE');
  });

  it('cannot be pushed over capacity by simultaneous requests', async () => {
    const date = nextDay();
    const collector = await world.collector({ capacity: 3 });
    const orders = [];
    for (let i = 0; i < 6; i += 1) orders.push(await world.order(customer, { delivery_date: date }));
    const responses = await Promise.all(orders.map((o) => world.assign(o.id, collector.id)));
    expect(responses.filter((r) => r.status === 200)).toHaveLength(3);
    expect(responses.filter((r) => r.body.error?.code === 'NOT_ELIGIBLE')).toHaveLength(3);
    const load = await t.db.one('select sum(quantity)::int as n from tiffin_orders where collector_id = $1 and delivery_date = $2', [collector.id, date]);
    expect(load.n).toBe(3);
  });

  it('gives one order to only one collector when two requests race', async () => {
    const date = nextDay();
    const a = await world.collector();
    const b = await world.collector();
    const order = await world.order(customer, { delivery_date: date });
    await Promise.all([world.assign(order.id, a.id), world.assign(order.id, b.id)]);
    const active = await t.db.rows('select * from collector_assignments where order_id = $1 and active', [order.id]);
    expect(active).toHaveLength(1);
  });
});

describe('optimisation', () => {
  it('plans each collector’s assigned orders and saves the run', async () => {
    const date = nextDay();
    const a = await world.collector();
    const b = await world.collector();
    const neighbour = await world.customer();
    const one = await world.order(customer, { delivery_date: date, quantity: 2 });
    const two = await world.order(neighbour, { delivery_date: date });
    const three = await world.order(neighbour, { delivery_date: date, preferred_time: '12:05', deadline_time: '12:10' });
    await world.assign(one.id, a.id);
    await world.assign(two.id, a.id);
    await world.assign(three.id, b.id);

    const response = await world.optimize([one.id, two.id, three.id], [a.id, b.id], { date });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const result = response.body;
    expect(result.summary).toMatchObject({ collectors_used: 2, orders_assigned: 3 });
    expect(result.summary.optimized_time).toBeLessThanOrEqual(result.summary.naive_time);
    expect(result.summary.saved_min).toBe(result.summary.naive_time - result.summary.optimized_time);
    expect(result.routes.map((r) => [r.collector_id, r.order_ids])).toEqual([[a.id, [one.id, two.id]], [b.id, [three.id]]]);
    expect(result.routes[0].tiffin_count).toBe(3);
    expect(result.routes[0].stops[0]).toMatchObject({ action: 'START', location_id: world.depot.id, arrival_min: 0 });
    expect(result.warnings).toEqual([expect.objectContaining({ order_id: three.id, collector_id: b.id, dest_id: world.office.id })]);

    const saved = (await t.api('GET', `/runs/${result.run_id}`, { token: world.admin.token })).body;
    expect(saved).toEqual(result);
    const list = (await t.api('GET', '/runs', { token: world.admin.token })).body;
    expect(list[0]).toMatchObject({ id: result.run_id, collector_count: 2, tiffin_count: 4, delivery_date: date });

    const order = (await t.api('GET', `/orders/${one.id}`, { token: customer.token })).body;
    expect(order.status).toBe('ROUTE_PLANNED');
    expect(order.stop_sequence).toBeGreaterThan(0);
    expect(order.estimated_arrival).toMatch(/^2099-07-/);
    expect((await world.assign(one.id, b.id)).body.error.code).toBe('INVALID_STATE'); // fixed once planned

    // running again is allowed and does not repeat the history entry
    expect((await world.optimize([one.id, two.id, three.id], [a.id, b.id], { date })).status).toBe(200);
    const after = (await t.api('GET', `/orders/${one.id}`, { token: customer.token })).body;
    expect(after.history.filter((h) => h.status === 'ROUTE_PLANNED')).toHaveLength(1);

    const mine = (await t.api('GET', '/collector/route', { token: a.token })).body;
    expect(mine.route.collector_id).toBe(a.id);
    expect(mine.locations.map((l) => l.id)).toContain(customer.home.id);
    expect(mine.locations.map((l) => l.id)).toContain(neighbour.home.id);
    expect(mine.edges.length).toBeGreaterThan(0);
  });

  it('will not drop planned or in-progress work from a collector’s route', async () => {
    const date = nextDay();
    const collector = await world.collector();
    const first = await world.order(customer, { delivery_date: date });
    await world.assign(first.id, collector.id);
    expect((await world.optimize([first.id], [collector.id], { date })).status).toBe(200);

    const second = await world.order(customer, { delivery_date: date });
    await world.assign(second.id, collector.id);
    const partial = await world.optimize([second.id], [collector.id], { date });
    expect(partial.body.error).toMatchObject({ code: 'INVALID_STATE' });
    expect(partial.body.error.message).toContain(`order ${first.id}`);
    expect((await world.optimize([first.id, second.id], [collector.id], { date })).status).toBe(200);

    await t.api('PUT', `/collector/assignments/${first.id}/status`, { token: collector.token, body: { status: 'PICKED_UP' } });
    const late = await world.optimize([second.id], [collector.id], { date });
    expect(late.body.error.message).toContain('already started');
  });

  it('rejects empty, duplicate and mismatched requests', async () => {
    const date = nextDay();
    const a = await world.collector();
    const b = await world.collector();
    const order = await world.order(customer, { delivery_date: date });
    expect((await world.optimize([], [a.id], { date })).body.error.code).toBe('NOTHING_TO_OPTIMISE');
    expect((await world.optimize([order.id], [], { date })).body.error.code).toBe('NOTHING_TO_OPTIMISE');
    expect((await world.optimize([order.id], [a.id], { date })).body.error.code).toBe('INVALID_STATE'); // not assigned yet
    await world.assign(order.id, a.id);
    expect((await world.optimize([order.id, order.id], [a.id], { date })).status).toBe(400);
    expect((await world.optimize([order.id], [b.id], { date })).body.error.code).toBe('INVALID_STATE');
    expect((await world.optimize([order.id], [a.id], { date: nextDay() })).body.error.code).toBe('INVALID_STATE');
    expect((await world.optimize([999999], [a.id], { date })).status).toBe(404);
    await t.api('PUT', '/collector/availability', { token: a.token, body: { available: false } });
    expect((await world.optimize([order.id], [a.id], { date })).body.error.code).toBe('NOT_ELIGIBLE');
  });

  it('changes nothing when one route cannot be planned', async () => {
    const date = nextDay();
    const far = await world.customer();
    const good = await world.collector();
    const bad = await world.collector();
    const first = await world.order(customer, { delivery_date: date });
    const second = await world.order(far, { delivery_date: date });
    await world.assign(first.id, good.id);
    await world.assign(second.id, bad.id);

    const edges = (await t.api('GET', '/edges', { token: world.admin.token })).body;
    const road = edges.find((e) => [e.from_id, e.to_id].includes(far.home.id));
    await t.api('PUT', `/edges/${road.id}`, { token: world.admin.token, body: { blocked: true } });

    const count = async () => (await t.db.one('select count(*)::int as n from optimization_runs')).n;
    const before = await count();
    const response = await world.optimize([first.id, second.id], [good.id, bad.id], { date });
    expect(response.body.error.code).toBe('NOT_CONNECTED');
    expect(response.body.error.message).toContain(far.home.name);
    expect(await count()).toBe(before);
    expect([await statusOf(first.id), await statusOf(second.id)]).toEqual(['ASSIGNED', 'ASSIGNED']);
  });

  it('rolls back if saving fails part way through', async () => {
    const date = nextDay();
    const collector = await world.collector();
    const order = await world.order(customer, { delivery_date: date, deadline_time: '12:30', preferred_time: '12:30' });
    await world.assign(order.id, collector.id);
    const before = (await t.db.one('select count(*)::int as n from optimization_runs')).n;
    // make the very last write of the transaction fail
    await t.db.rows(`create function fail_history() returns trigger language plpgsql as $$ begin
      if new.new_status = 'ROUTE_PLANNED' then raise exception 'simulated failure'; end if; return new; end $$;
      create trigger fail_history before insert on delivery_status_history for each row execute function fail_history();`);
    const quiet = console.error;
    console.error = () => {};
    try {
      const response = await world.optimize([order.id], [collector.id], { date });
      expect(response.status).toBe(500);
      expect(response.body.error).toEqual({ code: 'INTERNAL_ERROR', message: 'Something went wrong on the server.' });
    } finally {
      console.error = quiet;
      await t.db.rows('drop trigger fail_history on delivery_status_history; drop function fail_history();');
    }
    expect((await t.db.one('select count(*)::int as n from optimization_runs')).n).toBe(before);
    expect(await statusOf(order.id)).toBe('ASSIGNED');
    const row = await t.db.one('select estimated_arrival, stop_sequence from tiffin_orders where id = $1', [order.id]);
    expect(row).toEqual({ estimated_arrival: null, stop_sequence: null });
  });
});

describe('full journey', () => {
  it('goes from registration to a delivered tiffin', async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const person = await world.customer(); // register, verify, log in, add a home
    const collector = await world.collector({ capacity: 4 });
    const order = await world.order(person, { delivery_date: today, quantity: 2 }, { approve: false });
    await t.api('POST', `/admin/orders/${order.id}/approve`, { token: world.admin.token });
    expect((await world.assign(order.id, collector.id)).status).toBe(200);
    expect((await world.optimize([order.id], [collector.id], { date: today })).status).toBe(200);

    const rider = await t.login(collector.email);
    const dashboard = (await t.api('GET', '/collector/dashboard', { token: rider.token })).body;
    expect(dashboard).toMatchObject({ approval_status: 'APPROVED', capacity: 4, assigned_orders: 1, remaining_capacity: 2 });
    expect(dashboard.today.map((o) => o.id)).toEqual([order.id]);
    expect(dashboard.today[0].customer.email).toBeUndefined();

    const update = (status, token = rider.token) => t.api('PUT', `/collector/assignments/${order.id}/status`, { token, body: { status } });
    expect((await update('DELIVERED')).body.error.code).toBe('INVALID_STATE'); // cannot skip steps
    const stranger = await world.collector();
    expect((await update('PICKED_UP', stranger.token)).status).toBe(404);
    for (const status of ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED']) expect((await update(status)).body.status).toBe(status);

    const seen = (await t.api('GET', `/orders/${order.id}`, { token: person.token })).body;
    expect(seen.status).toBe('DELIVERED');
    expect(seen.history.map((h) => h.status)).toEqual(['PENDING_APPROVAL', 'APPROVED', 'ASSIGNED', 'ROUTE_PLANNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED']);
    expect(seen.history.at(-1).by_role).toBe('collector');
    const history = (await t.api('GET', '/collector/history', { token: rider.token })).body;
    expect(history.map((o) => o.id)).toContain(order.id);
  });
});
