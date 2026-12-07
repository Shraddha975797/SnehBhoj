// Every server call the screens make. Each one is either the demo handler or the real endpoint.
// The paths and payloads match the backend in backend/ (see BACKEND_INTEGRATION.md).
import { USE_MOCK, request } from './client';
import * as mock from '../mock/handlers';

const post = (path, body = {}) => request(path, { method: 'POST', body });
const put = (path, body) => request(path, { method: 'PUT', body });
const del = (path) => request(path, { method: 'DELETE' });
const pick = (mockCall, realCall) => (...args) => (USE_MOCK ? mockCall(...args) : realCall(...args));

// ----- tolerant shaping of backend data -----
const toNumber = (value) => (value === null || value === undefined || value === '' ? null : Number(value));
const location = (l) => ({ ...l, lat: toNumber(l.lat ?? l.latitude), lng: toNumber(l.lng ?? l.longitude) });
const edge = (e) => ({ ...e, blocked: Boolean(e.blocked) });
const map = (call, shape) => async (...args) => (await call(...args)).map(shape);

export function normalizeResult(raw) {
  if (!raw) return null;
  const routes = (raw.routes ?? []).map((route) => {
    const orderIds = route.order_ids ?? route.tiffin_ids ?? [];
    return {
      ...route,
      order_ids: orderIds,
      tiffin_count: route.tiffin_count ?? orderIds.length,
      stops: [...(route.stops ?? [])]
        .map((s) => ({ ...s, order_ids: s.order_ids ?? s.tiffin_ids ?? [] }))
        .sort((a, b) => a.stop_order - b.stop_order),
    };
  });
  const summary = { ...(raw.summary ?? {}) };
  summary.naive_time = summary.naive_time ?? routes.reduce((s, r) => s + (r.naive_time ?? 0), 0);
  summary.optimized_time = summary.optimized_time ?? routes.reduce((s, r) => s + (r.total_time ?? 0), 0);
  summary.saved_min = summary.saved_min ?? summary.naive_time - summary.optimized_time;
  summary.saved_percent = summary.saved_percent ?? (summary.naive_time > 0 ? (summary.saved_min / summary.naive_time) * 100 : 0);
  summary.collectors_used = summary.collectors_used ?? routes.length;
  summary.orders_assigned = summary.orders_assigned ?? summary.tiffins_assigned ?? routes.reduce((s, r) => s + r.order_ids.length, 0);
  const warnings = (raw.warnings ?? []).map((w) => ({ ...w, order_id: w.order_id ?? w.tiffin_id }));
  return { ...raw, routes, warnings, summary };
}

export const authApi = {
  register: pick(mock.auth.register, (data) => post('/auth/register', data)),
  login: pick(mock.auth.login, (data) => post('/auth/login', data)),
  demoLogin: mock.auth.demoLogin, // demo mode only
  me: pick(mock.auth.me, () => request('/auth/me')),
  logout: pick(mock.auth.logout, () => post('/auth/logout')),
  resendVerification: pick(mock.auth.emailUnavailable, (email) => post('/auth/resend-verification', { email })),
  verifyEmail: pick(mock.auth.emailUnavailable, (params) => post('/auth/verify-email', params)),
  forgotPassword: pick(mock.auth.emailUnavailable, (email) => post('/auth/forgot-password', { email })),
  resetPassword: pick(mock.auth.emailUnavailable, (data) => post('/auth/reset-password', data)),
  changeEmail: pick(mock.auth.emailUnavailable, (email) => post('/users/me/email', { email })),
};

export const profileApi = {
  update: pick(mock.profile.update, (data) => put('/users/me', data)),
  availability: pick(mock.profile.availability, (available) => put('/collector/availability', { available })),
};

export const locationApi = {
  list: map(pick(mock.locations.list, () => request('/locations')), location),
  create: pick(mock.locations.create, (data) => post('/locations', data)),
  update: pick(mock.locations.update, (id, data) => put(`/locations/${id}`, data)),
  remove: pick(mock.locations.remove, (id) => del(`/locations/${id}`)),
};

export const edgeApi = {
  list: map(pick(mock.edges.list, () => request('/edges')), edge),
  create: pick(mock.edges.create, (data) => post('/edges', data)),
  update: pick(mock.edges.update, (id, data) => put(`/edges/${id}`, data)),
  remove: pick(mock.edges.remove, (id) => del(`/edges/${id}`)),
};

export const orderApi = {
  create: pick(mock.orders.create, (data) => post('/orders', data)),
  mine: pick(mock.orders.mine, () => request('/orders/my')),
  get: pick(mock.orders.get, (id) => request(`/orders/${id}`)),
  places: map(pick(mock.orders.places, () => request('/locations/available')), location),
  cancel: pick(mock.orders.cancel, (id) => post(`/orders/${id}/cancel`)),
};

export const adminApi = {
  dashboard: pick(mock.admin.dashboard, () => request('/admin/dashboard')),
  users: pick(mock.admin.users, () => request('/admin/users')),
  setAccountStatus: pick(mock.admin.setAccountStatus, (id, status) => put(`/admin/users/${id}/status`, { status })),
  collectors: pick(mock.admin.collectors, () => request('/admin/collectors')),
  setCollector: pick(mock.admin.setCollector, (id, action, data) => post(`/admin/collectors/${id}/${action}`, data)),
  orders: pick(mock.admin.orders, () => request('/admin/orders')),
  approveOrder: pick(mock.admin.approveOrder, (id) => post(`/admin/orders/${id}/approve`)),
  rejectOrder: pick(mock.admin.rejectOrder, (id, reason) => post(`/admin/orders/${id}/reject`, { reason })),
  eligibleCollectors: pick(mock.admin.eligibleCollectors, (id) => request(`/admin/orders/${id}/eligible-collectors`)),
  assign: pick(mock.admin.assign, (id, collector_id) => post(`/admin/orders/${id}/assign`, { collector_id })),
  optimize: async (data) => normalizeResult(await (USE_MOCK ? mock.admin.optimize(data) : post('/optimize', data))),
  runs: pick(mock.admin.runs, () => request('/runs')),
  run: async (id) => normalizeResult(await (USE_MOCK ? mock.admin.run(id) : request(`/runs/${id}`))),
};

export const collectorApi = {
  dashboard: pick(mock.collector.dashboard, () => request('/collector/dashboard')),
  assignments: pick(mock.collector.assignments, () => request('/collector/assignments')),
  assignment: pick(mock.collector.assignment, (id) => request(`/collector/assignments/${id}`)),
  updateStatus: pick(mock.collector.updateStatus, (id, status) => put(`/collector/assignments/${id}/status`, { status })),
  route: async () => {
    const data = await (USE_MOCK ? mock.collector.route() : request('/collector/route'));
    return {
      ...data,
      locations: (data.locations ?? []).map(location),
      edges: (data.edges ?? []).map(edge),
      route: data.route ? normalizeResult({ routes: [data.route] }).routes[0] : null,
    };
  },
  history: pick(mock.collector.history, () => request('/collector/history')),
};
