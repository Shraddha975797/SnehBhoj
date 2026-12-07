// Starts a throw-away PostgreSQL server, applies the real migrations and builds the real app.
// Only Supabase Auth is replaced (see fakeAuth.js).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import EmbeddedPostgres from 'embedded-postgres';
import request from 'supertest';
import { createDb } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';
import { migrate } from '../../scripts/migrate.js';
import * as users from '../../src/repositories/user.repository.js';
import { createFakeAuth } from './fakeAuth.js';

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

export const PASSWORD = 'Test-pass-123';

export async function startTestServer({ authRateLimit = 10000, origins = ['http://localhost:5173'] } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'snehbhoj-pg-'));
  const port = await freePort();
  const postgres = new EmbeddedPostgres({
    databaseDir: join(directory, 'data'),
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
    onError: () => {},
  });
  await postgres.initialise();
  await postgres.start();
  await postgres.createDatabase('app');

  const db = createDb({ connectionString: `postgres://postgres:postgres@localhost:${port}/app`, ssl: false });
  // the parts Supabase normally provides
  await db.rows('create schema auth; create table auth.users (id uuid primary key); create role anon; create role authenticated;');
  await migrate(db);

  const auth = createFakeAuth(db);
  const config = { frontendOrigins: origins, frontendUrl: origins[0], authRateLimit };
  const app = createApp({ db, auth, config });

  // api('POST', '/orders', { token, body }) -> supertest response
  const api = (method, path, { token, body } = {}) => {
    const call = request(app)[method.toLowerCase()](`/api${path}`);
    if (token) call.set('Authorization', `Bearer ${token}`);
    return body === undefined ? call : call.send(body);
  };

  let counter = 0;
  const details = (role, extra = {}) => {
    counter += 1;
    return {
      role,
      full_name: `${role} ${counter}`,
      email: `${role}${counter}@example.test`,
      phone: `98765${String(counter).padStart(5, '0')}`,
      password: PASSWORD,
      language: 'en',
      address: '12 Test Lane',
      area: 'Dadar',
      city: 'Mumbai',
      ...(role === 'collector' ? { start_location_text: 'Near Dadar station', capacity: 10, experience: '2 years' } : {}),
      ...extra,
    };
  };

  async function login(email, password = PASSWORD) {
    const response = await api('POST', '/auth/login', { body: { email, password } });
    if (response.status !== 200) throw new Error(`login failed: ${JSON.stringify(response.body)}`);
    return { token: response.body.token, user: response.body.user };
  }

  // register -> click the emailed link -> log in
  async function signUp(role, extra) {
    const body = details(role, extra);
    const registered = await api('POST', '/auth/register', { body });
    if (registered.status !== 201) throw new Error(`register failed: ${JSON.stringify(registered.body)}`);
    const link = auth.lastMail(body.email, 'signup');
    await api('POST', '/auth/verify-email', { body: { token_hash: link.token_hash, type: 'signup' } });
    return { ...(await login(body.email)), email: body.email };
  }

  async function makeAdmin() {
    const email = 'admin@example.test';
    const { userId } = await auth.createVerifiedUser(email, PASSWORD);
    await users.insertProfile(db, { id: userId, full_name: 'Admin', email, phone: '+919000000000', role: 'admin', email_verified: true });
    return login(email);
  }

  async function stop() {
    await db.end();
    await postgres.stop();
    rmSync(directory, { recursive: true, force: true });
  }

  return { db, auth, app, api, details, login, signUp, makeAdmin, stop };
}

const must = (response, what) => {
  if (response.status >= 300) throw new Error(`${what}: ${response.status} ${JSON.stringify(response.body)}`);
  return response.body;
};

// A small network: depot - station - office, ten minutes each.
export async function setUpWorld(t) {
  const admin = await t.makeAdmin();
  const place = async (name, type, token = admin.token) => must(await t.api('POST', '/locations', { token, body: { name, type, lat: 19.02, lng: 72.84 } }), name);
  const link = async (from_id, to_id, time_min = 10) =>
    must(await t.api('POST', '/edges', { token: admin.token, body: { from_id, to_id, time_min, mode: 'WALK' } }), 'edge');

  const depot = await place('Depot', 'STATION');
  const station = await place('Dadar Station', 'STATION');
  const office = await place('BKC Office', 'OFFICE');
  await link(depot.id, station.id);
  await link(station.id, office.id);

  async function customer({ connected = true } = {}) {
    const person = await t.signUp('customer');
    const home = await place(`Home ${person.user.id}`, 'HOME', person.token);
    if (connected) await link(home.id, station.id, 5);
    return { ...person, home };
  }

  async function collector({ capacity = 10, start = depot.id, approve = true } = {}) {
    const person = await t.signUp('collector', { capacity });
    const id = person.user.collector.id;
    if (approve) must(await t.api('POST', `/admin/collectors/${id}/approve`, { token: admin.token, body: { start_location_id: start, capacity } }), 'approve');
    return { ...person, id };
  }

  const orderBody = (who, extra = {}) => ({
    pickup_location_id: who.home.id,
    destination_location_id: office.id,
    quantity: 1,
    delivery_date: '2099-06-01',
    preferred_time: '12:30',
    deadline_time: '13:00',
    instructions: '',
    ...extra,
  });

  async function order(who, extra, { approve = true } = {}) {
    const created = must(await t.api('POST', '/orders', { token: who.token, body: orderBody(who, extra) }), 'order');
    if (approve) must(await t.api('POST', `/admin/orders/${created.id}/approve`, { token: admin.token }), 'approve order');
    return created;
  }

  const assign = (orderId, collectorId) => t.api('POST', `/admin/orders/${orderId}/assign`, { token: admin.token, body: { collector_id: collectorId } });
  const optimize = (orderIds, collectorIds, extra = {}) =>
    t.api('POST', '/optimize', { token: admin.token, body: { date: '2099-06-01', start_time: '12:00', use_two_opt: true, order_ids: orderIds, collector_ids: collectorIds, ...extra } });

  return { admin, depot, station, office, place, link, customer, collector, order, orderBody, assign, optimize };
}
