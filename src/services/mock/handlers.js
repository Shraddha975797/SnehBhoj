// Demo-mode stand-in for the backend. It mirrors the permission and status rules so the
// screens behave sensibly, but it is NOT security: the real server must enforce everything.
// It never sends email, never verifies a registration and never calculates a route.
import { ApiError, session } from '../api/client';
import { db, persist, nextId } from './store';
import { ACTIVE_STATUSES, CLOSED_STATUSES } from '../../utils/constants';

const clone = (value) => (value === undefined ? null : JSON.parse(JSON.stringify(value)));
const fail = (code, status = 400) => {
  throw new ApiError(code, status);
};
const now = () => new Date().toISOString();
const state = () => db.state;

function currentUser() {
  const id = Number((session.get() ?? '').replace('demo-', ''));
  const user = state().users.find((u) => u.id === id);
  if (!user) fail('UNAUTHENTICATED', 401);
  if (user.account_status === 'SUSPENDED') fail('ACCOUNT_SUSPENDED', 403);
  return user;
}
function requireRole(...roles) {
  const user = currentUser();
  if (!roles.includes(user.role)) fail('FORBIDDEN', 403);
  if (user.role === 'collector' && !user.email_verified) fail('EMAIL_NOT_VERIFIED', 403);
  return user;
}
function approvedCollector() {
  const user = requireRole('collector');
  if (user.collector.approval_status !== 'APPROVED') fail('FORBIDDEN', 403);
  return user;
}
const find = (list, id) => list.find((item) => item.id === Number(id)) ?? fail('NOT_FOUND', 404);

// Every mock call is asynchronous, like a real request.
const op = (handler) => async (...args) => {
  await new Promise((resolve) => setTimeout(resolve, 150));
  const result = handler(...args);
  persist();
  return clone(result);
};

// ---------- shaping ----------
const place = (id) => state().locations.find((l) => l.id === id) ?? null;
const person = (id) => {
  const u = state().users.find((x) => x.id === id);
  return u ? { id: u.id, full_name: u.full_name, phone: u.phone, email: u.email } : null;
};
const shapeOrder = (o) => ({
  ...o,
  pickup: place(o.pickup_location_id),
  destination: place(o.destination_location_id),
  customer: person(o.customer_id),
  collector: o.collector_id ? person(o.collector_id) : null,
  can_cancel: o.status === 'PENDING_APPROVAL',
  can_reassign: o.status === 'ASSIGNED',
});
const newestFirst = (a, b) => b.id - a.id;

function setStatus(order, status, role) {
  order.status = status;
  order.history.push({ status, at: now(), by_role: role });
}

// Tiffin boxes a collector holds on a given day, delivered ones included.
const loadOf = (collectorId, date, ignoreOrderId) =>
  state()
    .orders.filter((o) => o.collector_id === collectorId && o.delivery_date === date && !['CANCELLED', 'REJECTED'].includes(o.status) && o.id !== ignoreOrderId)
    .reduce((sum, o) => sum + o.quantity, 0);

function shapeCollector(user, date = null) {
  const active = state().orders.filter((o) => o.collector_id === user.id && ACTIVE_STATUSES.includes(o.status) && (!date || o.delivery_date === date));
  const tiffins = loadOf(user.id, date ?? new Date().toISOString().slice(0, 10));
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone,
    address: user.address,
    area: user.area,
    city: user.city,
    email_verified: user.email_verified,
    ...user.collector,
    start_location: place(user.collector.start_location_id),
    assigned_orders: active.length,
    assigned_tiffins: tiffins,
    remaining_capacity: Math.max(0, user.collector.capacity - tiffins),
  };
}

function eligibility(user, order) {
  const reasons = [];
  if (user.collector.approval_status !== 'APPROVED') reasons.push('NOT_APPROVED');
  if (!user.collector.available || user.account_status !== 'ACTIVE') reasons.push('UNAVAILABLE');
  if (user.collector.capacity - loadOf(user.id, order.delivery_date, order.id) < order.quantity) reasons.push('NO_CAPACITY');
  if (!['APPROVED', 'ASSIGNED'].includes(order.status)) reasons.push('ORDER_STATE');
  if (!user.collector.start_location_id) reasons.push('NO_START');
  return reasons;
}

const collectorsList = () => state().users.filter((u) => u.role === 'collector');

// ---------- authentication ----------
export const auth = {
  register: op((data) => {
    if (!['customer', 'collector'].includes(data.role)) fail('FORBIDDEN', 403); // no public admin sign-up
    if (state().users.some((u) => u.email.toLowerCase() === data.email.toLowerCase())) fail('EMAIL_EXISTS', 409);
    const { password, role, capacity, start_location_text, experience, ...profile } = data; // password is discarded
    const user = {
      ...profile,
      id: nextId(state().users),
      role,
      email_verified: false, // no email can be sent, so it stays unverified
      account_status: 'ACTIVE',
      created_at: now(),
      ...(role === 'collector' && {
        collector: { approval_status: 'PENDING', capacity: Number(capacity), start_location_id: null, start_location_text, experience, available: true },
      }),
    };
    state().users.push(user);
    return { email: user.email, role };
  }),
  login: op(({ email }) => {
    const user = state().users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (user && !user.email_verified) fail('EMAIL_NOT_VERIFIED', 403);
    fail('DEMO_NO_PASSWORD', 400);
  }),
  demoLogin: op((role) => {
    const user = state().users.find((u) => u.demo && u.role === role) ?? fail('NOT_FOUND', 404);
    if (user.account_status === 'SUSPENDED') fail('ACCOUNT_SUSPENDED', 403);
    return { token: `demo-${user.id}`, user };
  }),
  me: op(() => currentUser()),
  logout: op(() => ({ ok: true })),
  emailUnavailable: op(() => fail('DEMO_UNAVAILABLE', 501)),
};

// ---------- profile ----------
export const profile = {
  update: op((data) => {
    const user = currentUser();
    const allowed = ['full_name', 'phone', 'address', 'area', 'city', 'delivery_notes', 'language'];
    allowed.forEach((key) => data[key] !== undefined && (user[key] = data[key]));
    return user;
  }),
  availability: op((available) => {
    const user = approvedCollector();
    user.collector.available = Boolean(available);
    return user;
  }),
};

// ---------- locations and connections ----------
const visibleLocations = (user) =>
  user.role === 'admin' ? state().locations : state().locations.filter((l) => l.owner_id === user.id);

function mayEdit(user, location) {
  if (user.role !== 'admin' && location.owner_id !== user.id) fail('FORBIDDEN', 403);
}

export const locations = {
  list: op(() => visibleLocations(requireRole('admin', 'customer'))),
  create: op((data) => {
    const user = requireRole('admin', 'customer');
    if (user.role === 'customer' && data.type === 'STATION') fail('FORBIDDEN', 403);
    const item = { ...data, id: nextId(state().locations), owner_id: user.role === 'customer' ? user.id : null };
    state().locations.push(item);
    return item;
  }),
  update: op((id, data) => {
    const user = requireRole('admin', 'customer');
    const item = find(state().locations, id);
    mayEdit(user, item);
    Object.assign(item, { name: data.name, type: data.type, lat: data.lat, lng: data.lng });
    return item;
  }),
  remove: op((id) => {
    const user = requireRole('admin', 'customer');
    const item = find(state().locations, id);
    mayEdit(user, item);
    const used =
      state().orders.some((o) => o.pickup_location_id === item.id || o.destination_location_id === item.id) ||
      collectorsList().some((c) => c.collector.start_location_id === item.id);
    if (used) fail('LOCATION_IN_USE', 409);
    state().locations = state().locations.filter((l) => l.id !== item.id);
    state().edges = state().edges.filter((e) => e.from_id !== item.id && e.to_id !== item.id);
    return { deleted: true };
  }),
};

export const edges = {
  list: op(() => {
    requireRole('admin');
    return state().edges;
  }),
  create: op((data) => {
    requireRole('admin');
    const item = { ...data, id: nextId(state().edges), blocked: false };
    state().edges.push(item);
    return item;
  }),
  update: op((id, data) => {
    requireRole('admin');
    const item = find(state().edges, id);
    Object.assign(item, data);
    return item;
  }),
  remove: op((id) => {
    requireRole('admin');
    find(state().edges, id);
    state().edges = state().edges.filter((e) => e.id !== Number(id));
    return { deleted: true };
  }),
};

// ---------- customer orders ----------
function ownOrder(id) {
  const user = requireRole('customer', 'admin');
  const order = find(state().orders, id);
  // another customer's order is reported as missing, not as forbidden
  if (user.role === 'customer' && order.customer_id !== user.id) fail('NOT_FOUND', 404);
  return order;
}

export const orders = {
  create: op((data) => {
    const user = requireRole('customer');
    const pickup = find(state().locations, data.pickup_location_id);
    const destination = find(state().locations, data.destination_location_id);
    if (pickup.owner_id !== user.id || (destination.owner_id !== user.id && destination.owner_id !== null)) fail('FORBIDDEN', 403);
    const order = { ...data, id: nextId(state().orders), customer_id: user.id, collector_id: null, created_at: now(), history: [] };
    setStatus(order, 'PENDING_APPROVAL', 'customer');
    state().orders.push(order);
    return shapeOrder(order);
  }),
  mine: op(() => {
    const user = requireRole('customer');
    return state().orders.filter((o) => o.customer_id === user.id).sort(newestFirst).map(shapeOrder);
  }),
  get: op((id) => shapeOrder(ownOrder(id))),
  // saved places a customer may order between: their own, plus network offices
  places: op(() => {
    const user = requireRole('customer');
    return state().locations.filter((l) => l.owner_id === user.id || (l.owner_id === null && l.type === 'OFFICE'));
  }),
  cancel: op((id) => {
    requireRole('customer');
    const order = ownOrder(id);
    if (order.status !== 'PENDING_APPROVAL') fail('INVALID_STATE', 409);
    setStatus(order, 'CANCELLED', 'customer');
    return shapeOrder(order);
  }),
};

// ---------- admin ----------
export const admin = {
  dashboard: op(() => {
    requireRole('admin');
    const all = state().orders;
    const cols = collectorsList();
    const count = (...statuses) => all.filter((o) => statuses.includes(o.status)).length;
    const activity = [
      ...all.flatMap((o) =>
        o.history.map((h) => ({
          type: h.status === 'PENDING_APPROVAL' ? 'ORDER_PLACED' : 'ORDER_STATUS',
          at: h.at,
          order_id: o.id,
          status: h.status,
          name: person(o.customer_id)?.full_name,
        })),
      ),
      ...state().users.filter((u) => !u.demo).map((u) => ({ type: 'USER_REGISTERED', at: u.created_at, name: u.full_name })),
    ];
    return {
      users: state().users.filter((u) => u.role === 'customer').length,
      collectors: cols.length,
      pending_collectors: cols.filter((c) => c.collector.approval_status === 'PENDING').length,
      orders: all.length,
      pending_orders: count('PENDING_APPROVAL'),
      approved_orders: count('APPROVED'),
      active_deliveries: count(...ACTIVE_STATUSES),
      completed_deliveries: count('DELIVERED'),
      available_collectors: cols.filter((c) => c.collector.approval_status === 'APPROVED' && c.collector.available).length,
      recent_activity: activity.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8),
    };
  }),
  users: op(() => {
    requireRole('admin');
    return state()
      .users.filter((u) => u.role === 'customer')
      .map((u) => ({ ...u, order_count: state().orders.filter((o) => o.customer_id === u.id).length }));
  }),
  setAccountStatus: op((id, status) => {
    requireRole('admin');
    const user = find(state().users, id);
    if (user.role !== 'customer') fail('FORBIDDEN', 403);
    user.account_status = status;
    return user;
  }),
  collectors: op(() => {
    requireRole('admin');
    return collectorsList().map((c) => shapeCollector(c));
  }),
  setCollector: op((id, action, data = {}) => {
    requireRole('admin');
    const user = find(collectorsList(), id);
    const next = { approve: 'APPROVED', reject: 'REJECTED', suspend: 'SUSPENDED', reactivate: 'APPROVED' }[action] ?? fail('INVALID_STATE');
    if (action === 'approve') {
      find(state().locations, data.start_location_id);
      user.collector.start_location_id = Number(data.start_location_id);
      user.collector.capacity = Number(data.capacity);
    }
    user.collector.approval_status = next;
    user.collector.rejection_reason = action === 'reject' ? data.reason : '';
    return shapeCollector(user);
  }),
  orders: op(() => {
    requireRole('admin');
    return [...state().orders].sort(newestFirst).map(shapeOrder);
  }),
  approveOrder: op((id) => {
    requireRole('admin');
    const order = find(state().orders, id);
    if (order.status !== 'PENDING_APPROVAL') fail('INVALID_STATE', 409);
    order.approved_at = now();
    setStatus(order, 'APPROVED', 'admin');
    return shapeOrder(order);
  }),
  rejectOrder: op((id, reason) => {
    requireRole('admin');
    const order = find(state().orders, id);
    if (order.status !== 'PENDING_APPROVAL') fail('INVALID_STATE', 409);
    order.rejection_reason = reason;
    setStatus(order, 'REJECTED', 'admin');
    return shapeOrder(order);
  }),
  eligibleCollectors: op((orderId) => {
    requireRole('admin');
    const order = find(state().orders, orderId);
    return collectorsList()
      .filter((c) => c.collector.approval_status === 'APPROVED')
      .map((c) => {
        const reasons = eligibility(c, order);
        return { ...shapeCollector(c, order.delivery_date), eligible: reasons.length === 0, reasons };
      });
  }),
  assign: op((orderId, collectorId) => {
    requireRole('admin');
    const order = find(state().orders, orderId);
    const collector = find(collectorsList(), collectorId);
    if (eligibility(collector, order).length) fail('NOT_ELIGIBLE', 409); // checked again before saving
    order.collector_id = collector.id;
    setStatus(order, 'ASSIGNED', 'admin');
    return shapeOrder(order);
  }),
  optimize: op(({ order_ids, collector_ids }) => {
    requireRole('admin');
    if (!order_ids?.length || !collector_ids?.length) fail('NOTHING_TO_OPTIMISE');
    fail('OPTIMIZER_UNAVAILABLE', 501);
  }),
  runs: op(() => {
    requireRole('admin');
    return [];
  }),
  run: op(() => fail('NOT_FOUND', 404)),
};

// ---------- collector ----------
const mine = (user) => state().orders.filter((o) => o.collector_id === user.id);
// a collector sees the customer's name and phone only for their own orders
const shapeAssignment = (o) => ({ ...shapeOrder(o), stop_sequence: null, can_cancel: false, can_reassign: false });

export const collector = {
  dashboard: op(() => {
    const user = requireRole('collector');
    const approved = user.collector.approval_status === 'APPROVED';
    const all = approved ? mine(user) : [];
    return {
      approval_status: user.collector.approval_status,
      rejection_reason: user.collector.rejection_reason ?? '',
      capacity: user.collector.capacity,
      available: user.collector.available,
      assigned_orders: all.filter((o) => ACTIVE_STATUSES.includes(o.status)).length,
      remaining_capacity: shapeCollector(user, new Date().toISOString().slice(0, 10)).remaining_capacity,
      active_deliveries: all.filter((o) => ['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status)).length,
      completed_deliveries: all.filter((o) => o.status === 'DELIVERED').length,
      today: all.filter((o) => o.delivery_date === new Date().toISOString().slice(0, 10) && !CLOSED_STATUSES.includes(o.status)).map(shapeAssignment),
    };
  }),
  assignments: op(() => mine(approvedCollector()).filter((o) => ACTIVE_STATUSES.includes(o.status)).map(shapeAssignment)),
  assignment: op((id) => {
    const user = approvedCollector();
    const order = find(state().orders, id);
    if (order.collector_id !== user.id) fail('NOT_FOUND', 404);
    return shapeAssignment(order);
  }),
  updateStatus: op((id, status) => {
    const user = approvedCollector();
    const order = find(state().orders, id);
    if (order.collector_id !== user.id) fail('NOT_FOUND', 404);
    const allowed = { ASSIGNED: 'PICKED_UP', ROUTE_PLANNED: 'PICKED_UP', PICKED_UP: 'OUT_FOR_DELIVERY', OUT_FOR_DELIVERY: 'DELIVERED' };
    if (allowed[order.status] !== status) fail('INVALID_STATE', 409);
    setStatus(order, status, 'collector');
    return shapeAssignment(order);
  }),
  // No route exists in demo mode: only the places involved.
  route: op(() => {
    const user = approvedCollector();
    const active = mine(user).filter((o) => ACTIVE_STATUSES.includes(o.status));
    const ids = new Set([user.collector.start_location_id, ...active.flatMap((o) => [o.pickup_location_id, o.destination_location_id])]);
    const connections = state().edges.filter((e) => ids.has(e.from_id) && ids.has(e.to_id));
    return { route: null, locations: state().locations.filter((l) => ids.has(l.id)), edges: connections, start_location_id: user.collector.start_location_id };
  }),
  history: op(() => mine(approvedCollector()).filter((o) => CLOSED_STATUSES.includes(o.status)).sort(newestFirst).map(shapeAssignment)),
};
