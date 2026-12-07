// Every endpoint, with who may call it. Each handler validates, then calls a service.
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize, approvedCollector, handle } from '../middleware/auth.js';
import { parse, schemas } from '../middleware/validate.js';
import * as users from '../repositories/user.repository.js';
import * as authService from '../services/auth.service.js';
import * as network from '../services/network.service.js';
import * as orderService from '../services/order.service.js';
import * as allocation from '../services/allocation.service.js';
import * as collectorService from '../services/collector.service.js';
import * as adminService from '../services/admin.service.js';
import * as optimization from '../services/optimization.service.js';

const send = (res, data, status = 200) => res.status(status).json(data);
const idOf = (req) => parse(schemas.id, req.params).id;

export function createRouter(deps) {
  const { db, auth, config } = deps;
  const router = Router();
  const signedIn = authenticate(deps);
  const as = (...roles) => [signedIn, authorize(...roles)];
  const customer = as('customer');
  const admin = as('admin');
  const collector = as('collector');
  const approved = [...collector, approvedCollector(deps)];

  // slows password guessing and email flooding
  const limited = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.authRateLimit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => send(res, { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again in a few minutes.' } }, 429),
  });

  router.get('/health', handle(async (req, res) => {
    await db.one('select 1');
    send(res, { ok: true });
  }));

  // ----- authentication -----
  router.post('/auth/register', limited, handle(async (req, res) => send(res, await authService.register(deps, parse(schemas.register, req.body)), 201)));
  router.post('/auth/login', limited, handle(async (req, res) => send(res, await authService.login(deps, parse(schemas.login, req.body)))));
  router.post('/auth/verify-email', limited, handle(async (req, res) => send(res, await authService.verifyEmail(deps, parse(schemas.link, req.body)))));
  router.post('/auth/resend-verification', limited, handle(async (req, res) => send(res, await authService.resendVerification(deps, parse(schemas.emailOnly, req.body).email))));
  router.post('/auth/forgot-password', limited, handle(async (req, res) => send(res, await authService.forgotPassword(deps, parse(schemas.emailOnly, req.body).email))));
  router.post('/auth/reset-password', limited, handle(async (req, res) => send(res, await authService.resetPassword(deps, parse(schemas.resetPassword, req.body)))));
  router.get('/auth/me', signedIn, handle(async (req, res) => send(res, await users.toApiUser(db, req.user))));
  router.post('/auth/logout', handle(async (req, res) => {
    const token = (req.get('authorization') ?? '').replace(/^Bearer /, '');
    if (token) await auth.signOut(token);
    send(res, { ok: true });
  }));

  // ----- own profile -----
  router.put('/users/me', signedIn, handle(async (req, res) => {
    const updated = await users.updateProfile(db, req.user.public_id, parse(schemas.profile, req.body));
    send(res, await users.toApiUser(db, updated));
  }));
  router.post('/users/me/email', signedIn, limited, handle(async (req, res) => {
    const { email } = parse(schemas.emailOnly, req.body);
    send(res, await authService.changeEmail(deps, { profile: req.user, token: req.token }, email));
  }));

  // ----- places and connections -----
  const places = as('customer', 'admin');
  router.get('/locations/available', customer, handle(async (req, res) => send(res, await network.available(db, req.user))));
  router.get('/locations', places, handle(async (req, res) => send(res, await network.list(db, req.user))));
  router.post('/locations', places, handle(async (req, res) => send(res, await network.create(db, req.user, parse(schemas.location, req.body)), 201)));
  router.put('/locations/:id', places, handle(async (req, res) => send(res, await network.update(db, req.user, idOf(req), parse(schemas.location, req.body)))));
  router.delete('/locations/:id', places, handle(async (req, res) => send(res, await network.remove(db, req.user, idOf(req)))));

  router.get('/edges', admin, handle(async (req, res) => send(res, await network.listEdges(db))));
  router.post('/edges', admin, handle(async (req, res) => send(res, await network.createEdge(db, parse(schemas.edge, req.body)), 201)));
  router.put('/edges/:id', admin, handle(async (req, res) => send(res, await network.updateEdge(db, idOf(req), parse(schemas.edgePatch, req.body)))));
  router.delete('/edges/:id', admin, handle(async (req, res) => send(res, await network.removeEdge(db, idOf(req)))));

  // ----- customer orders -----
  router.post('/orders', customer, handle(async (req, res) => send(res, await orderService.create(db, req.user, parse(schemas.order, req.body)), 201)));
  router.get('/orders/my', customer, handle(async (req, res) => send(res, await orderService.mine(db, req.user))));
  router.get('/orders/:id', places, handle(async (req, res) => send(res, await orderService.get(db, req.user, idOf(req)))));
  router.post('/orders/:id/cancel', customer, handle(async (req, res) => send(res, await orderService.cancel(db, req.user, idOf(req)))));

  // ----- admin -----
  router.get('/admin/dashboard', admin, handle(async (req, res) => send(res, await adminService.dashboard(db))));
  router.get('/admin/users', admin, handle(async (req, res) => send(res, await adminService.customers(db))));
  router.put('/admin/users/:id/status', admin, handle(async (req, res) => send(res, await adminService.setAccountStatus(db, req.user, idOf(req), parse(schemas.accountStatus, req.body).status))));

  router.get('/admin/collectors', admin, handle(async (req, res) => send(res, await collectorService.list(db))));
  router.post('/admin/collectors/:id/approve', admin, handle(async (req, res) => send(res, await collectorService.approve(db, req.user, idOf(req), parse(schemas.approveCollector, req.body)))));
  router.post('/admin/collectors/:id/reject', admin, handle(async (req, res) => send(res, await collectorService.reject(db, req.user, idOf(req), parse(schemas.reason, req.body).reason))));
  router.post('/admin/collectors/:id/suspend', admin, handle(async (req, res) => send(res, await collectorService.suspend(db, req.user, idOf(req)))));
  router.post('/admin/collectors/:id/reactivate', admin, handle(async (req, res) => send(res, await collectorService.reactivate(db, req.user, idOf(req)))));

  router.get('/admin/orders', admin, handle(async (req, res) => send(res, await orderService.all(db))));
  router.post('/admin/orders/:id/approve', admin, handle(async (req, res) => send(res, await orderService.approve(db, req.user, idOf(req)))));
  router.post('/admin/orders/:id/reject', admin, handle(async (req, res) => send(res, await orderService.reject(db, req.user, idOf(req), parse(schemas.reason, req.body).reason))));
  router.get('/admin/orders/:id/eligible-collectors', admin, handle(async (req, res) => send(res, await allocation.eligibleCollectors(db, idOf(req)))));
  router.post('/admin/orders/:id/assign', admin, handle(async (req, res) => send(res, await allocation.assign(db, req.user, idOf(req), parse(schemas.assign, req.body).collector_id))));

  // ----- optimisation -----
  router.post('/optimize', admin, handle(async (req, res) => send(res, await optimization.optimize(db, req.user, parse(schemas.optimize, req.body)))));
  router.get('/runs', admin, handle(async (req, res) => send(res, await optimization.runs(db))));
  router.get('/runs/:id', admin, handle(async (req, res) => send(res, await optimization.run(db, idOf(req)))));

  // ----- collector -----
  router.get('/collector/dashboard', collector, handle(async (req, res) => send(res, await collectorService.dashboard(db, req.user))));
  router.put('/collector/availability', approved, handle(async (req, res) => {
    const { available } = parse(schemas.availability, req.body);
    await db.rows('update collectors set available = $2 where id = $1', [req.collector.id, available]);
    send(res, await users.toApiUser(db, req.user));
  }));
  router.get('/collector/assignments', approved, handle(async (req, res) => send(res, await collectorService.assignments(db, req.collector))));
  router.get('/collector/assignments/:id', approved, handle(async (req, res) => send(res, await collectorService.assignment(db, req.collector, idOf(req)))));
  router.put('/collector/assignments/:id/status', approved, handle(async (req, res) => send(res, await collectorService.updateStatus(db, req.user, req.collector, idOf(req), parse(schemas.deliveryStatus, req.body)))));
  router.get('/collector/route', approved, handle(async (req, res) => send(res, await collectorService.route(db, req.collector))));
  router.get('/collector/history', approved, handle(async (req, res) => send(res, await collectorService.history(db, req.collector))));

  return router;
}
