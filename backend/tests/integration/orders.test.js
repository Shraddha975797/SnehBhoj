import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startTestServer, setUpWorld } from '../helpers/server.js';

let t;
let world;
let alice;
let bob;
beforeAll(async () => {
  t = await startTestServer();
  world = await setUpWorld(t);
  alice = await world.customer();
  bob = await world.customer();
}, 120000);
afterAll(() => t?.stop());

describe('locations and connections', () => {
  it('shows customers only their own places, plus shared offices for choosing', async () => {
    const own = (await t.api('GET', '/locations', { token: alice.token })).body;
    expect(own.map((l) => l.id)).toEqual([alice.home.id]);
    const available = (await t.api('GET', '/locations/available', { token: alice.token })).body.map((l) => l.id);
    expect(available).toEqual(expect.arrayContaining([alice.home.id, world.office.id]));
    expect(available).not.toContain(bob.home.id);
  });

  it('saves the position picked on the map and rejects missing or far-away ones', async () => {
    const body = { name: 'Second home', type: 'HOME', lat: 19.1197, lng: 72.8464 };
    const send = (extra) => t.api('POST', '/locations', { token: alice.token, body: { ...body, ...extra } });
    for (const bad of [{ lat: undefined }, { lng: undefined }, { lat: 28.6 }, { lng: 77.2 }, { lat: '19.1' }]) {
      expect((await send(bad)).status, JSON.stringify(bad)).toBe(400);
    }
    const created = await send();
    expect(created.body).toMatchObject({ lat: 19.1197, lng: 72.8464 });
    const moved = await t.api('PUT', `/locations/${created.body.id}`, { token: alice.token, body: { ...body, lat: 19.05 } });
    expect(moved.body.lat).toBe(19.05);
  });

  it('protects other people’s places and shared places', async () => {
    const body = { name: 'Mine now', type: 'HOME', lat: 19, lng: 72.8 };
    expect((await t.api('PUT', `/locations/${bob.home.id}`, { token: alice.token, body })).status).toBe(404);
    expect((await t.api('DELETE', `/locations/${bob.home.id}`, { token: alice.token })).status).toBe(404);
    expect((await t.api('DELETE', `/locations/${world.station.id}`, { token: alice.token })).status).toBe(403);
    expect((await t.api('POST', '/locations', { token: alice.token, body: { name: 'My station', type: 'STATION', lat: 19, lng: 72.8 } })).status).toBe(403);
  });

  it('lets only an admin manage connections, and rejects invalid ones', async () => {
    const body = { from_id: world.depot.id, to_id: world.office.id, time_min: 9, mode: 'TRAIN' };
    expect((await t.api('POST', '/edges', { token: alice.token, body })).status).toBe(403);
    const send = (extra) => t.api('POST', '/edges', { token: world.admin.token, body: { ...body, ...extra } });
    expect((await send({ to_id: world.depot.id })).status).toBe(400);
    expect((await send({ time_min: 0 })).status).toBe(400);
    expect((await send({ to_id: 999999 })).status).toBe(400);
    expect((await send({ from_id: world.station.id, to_id: world.depot.id })).body.error.code).toBe('INVALID_STATE'); // reversed duplicate
  });

  it('blocks and unblocks a connection', async () => {
    const [edge] = (await t.api('GET', '/edges', { token: world.admin.token })).body;
    const blocked = await t.api('PUT', `/edges/${edge.id}`, { token: world.admin.token, body: { blocked: true } });
    expect(blocked.body).toMatchObject({ id: edge.id, blocked: true, time_min: edge.time_min });
    const open = await t.api('PUT', `/edges/${edge.id}`, { token: world.admin.token, body: { blocked: false } });
    expect(open.body.blocked).toBe(false);
  });
});

describe('orders', () => {
  it('creates a pending order with its places and history', async () => {
    const response = await t.api('POST', '/orders', { token: alice.token, body: { ...world.orderBody(alice), status: 'DELIVERED', customer_id: bob.user.id } });
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      status: 'PENDING_APPROVAL', customer_id: alice.user.id, delivery_date: '2099-06-01', preferred_time: '12:30', deadline_time: '13:00', can_cancel: true, collector: null,
    });
    expect(response.body.pickup).toMatchObject({ name: alice.home.name, lat: 19.02, lng: 72.84 });
    expect(response.body.history).toHaveLength(1);
    expect((await t.api('GET', '/locations', { token: alice.token })).status).toBe(200);
    const inUse = await t.api('DELETE', `/locations/${alice.home.id}`, { token: alice.token });
    expect(inUse.body.error.code).toBe('LOCATION_IN_USE');
  });

  it('validates the order', async () => {
    const send = (extra) => t.api('POST', '/orders', { token: alice.token, body: world.orderBody(alice, extra) });
    for (const bad of [
      { quantity: 0 }, { quantity: 21 }, { delivery_date: '2001-01-01' }, { delivery_date: '2099-02-30' }, { deadline_time: '11:00' },
      { pickup_location_id: bob.home.id }, { destination_location_id: world.station.id }, { destination_location_id: 999999 },
    ]) {
      const response = await send(bad);
      expect(response.status, JSON.stringify(bad)).toBe(400);
    }
  });

  it('hides another customer’s order', async () => {
    const order = await world.order(alice, {}, { approve: false });
    expect((await t.api('GET', `/orders/${order.id}`, { token: bob.token })).status).toBe(404);
    expect((await t.api('POST', `/orders/${order.id}/cancel`, { token: bob.token })).status).toBe(404);
    expect((await t.api('GET', '/orders/my', { token: bob.token })).body).toEqual([]);
    expect((await t.api('GET', `/orders/${order.id}`, { token: alice.token })).status).toBe(200);
    const asAdmin = await t.api('GET', `/orders/${order.id}`, { token: world.admin.token });
    expect(asAdmin.body.customer.email).toBe(alice.email);
  });

  it('cancels only while awaiting approval', async () => {
    const first = await world.order(alice, {}, { approve: false });
    expect((await t.api('POST', `/orders/${first.id}/cancel`, { token: alice.token })).body.status).toBe('CANCELLED');
    const second = await world.order(alice);
    expect((await t.api('POST', `/orders/${second.id}/cancel`, { token: alice.token })).body.error.code).toBe('INVALID_STATE');
  });

  it('approves or rejects only pending orders', async () => {
    const order = await world.order(alice, {}, { approve: false });
    expect((await t.api('POST', `/admin/orders/${order.id}/approve`, { token: alice.token })).status).toBe(403);
    expect((await t.api('POST', `/admin/orders/${order.id}/reject`, { token: world.admin.token, body: {} })).status).toBe(400);
    const rejected = await t.api('POST', `/admin/orders/${order.id}/reject`, { token: world.admin.token, body: { reason: 'Outside area' } });
    expect(rejected.body).toMatchObject({ status: 'REJECTED', rejection_reason: 'Outside area' });
    const again = await t.api('POST', `/admin/orders/${order.id}/approve`, { token: world.admin.token });
    expect(again.body.error.code).toBe('INVALID_STATE');
  });

  it('will not approve an order whose places are not connected', async () => {
    const island = await world.customer({ connected: false });
    const order = await world.order(island, {}, { approve: false });
    const response = await t.api('POST', `/admin/orders/${order.id}/approve`, { token: world.admin.token });
    expect(response.body.error.code).toBe('NOT_CONNECTED');
    await world.link(island.home.id, world.station.id);
    expect((await t.api('POST', `/admin/orders/${order.id}/approve`, { token: world.admin.token })).body.status).toBe('APPROVED');
  });
});

describe('customer accounts', () => {
  it('suspends and restores a customer, with an audit record', async () => {
    const person = await t.signUp('customer');
    const status = (value) => t.api('PUT', `/admin/users/${person.user.id}/status`, { token: world.admin.token, body: { status: value } });
    await status('SUSPENDED');
    expect((await t.api('GET', '/orders/my', { token: person.token })).body.error.code).toBe('ACCOUNT_SUSPENDED');
    await status('ACTIVE');
    expect((await t.api('GET', '/orders/my', { token: person.token })).status).toBe(200);
    const log = await t.db.rows("select action from audit_log where entity = 'profile' and entity_id = $1 order by id", [person.user.id]);
    expect(log.map((l) => l.action)).toEqual(['REGISTERED', 'ACCOUNT_SUSPENDED', 'ACCOUNT_ACTIVE']);
  });

  it('keeps customers and collectors out of admin endpoints', async () => {
    const collector = await world.collector();
    for (const path of ['/admin/dashboard', '/admin/users', '/admin/orders', '/admin/collectors', '/runs', '/edges']) {
      expect((await t.api('GET', path, { token: alice.token })).status, path).toBe(403);
      expect((await t.api('GET', path, { token: collector.token })).status, path).toBe(403);
    }
    expect((await t.api('POST', '/optimize', { token: alice.token, body: {} })).status).toBe(403);
    expect((await t.api('GET', '/orders/my', { token: collector.token })).status).toBe(403);
    expect((await t.api('GET', '/collector/dashboard', { token: alice.token })).status).toBe(403);
  });

  it('summarises the system for the admin', async () => {
    const dashboard = (await t.api('GET', '/admin/dashboard', { token: world.admin.token })).body;
    expect(dashboard.users).toBeGreaterThanOrEqual(3);
    expect(dashboard.recent_activity.length).toBeGreaterThan(0);
    expect(dashboard.recent_activity.length).toBeLessThanOrEqual(8);
    const users = (await t.api('GET', '/admin/users', { token: world.admin.token })).body;
    expect(users.every((u) => u.role === 'customer')).toBe(true);
    expect(users.find((u) => u.id === alice.user.id).order_count).toBeGreaterThan(0);
  });
});
