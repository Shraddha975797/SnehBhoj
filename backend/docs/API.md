# Snehbhoj API reference

Base path `/api`. JSON, `snake_case`, integer IDs. Dates are `YYYY-MM-DD`, times `HH:MM` (India time), timestamps
ISO 8601, phones `+91XXXXXXXXXX`. Send `Authorization: Bearer <token>` on everything except the public endpoints.

## Errors

```json
{ "error": { "code": "NOT_ELIGIBLE", "message": "The collector does not have enough capacity for that day." } }
```

| Code | HTTP | When |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | A field is missing or invalid |
| `NOTHING_TO_OPTIMISE` | 400 | No orders or no collectors selected |
| `LINK_EXPIRED` | 400 | Email link invalid, used or expired |
| `UNAUTHENTICATED` | 401 | Missing or invalid token |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `EMAIL_NOT_VERIFIED`, `ACCOUNT_SUSPENDED`, `FORBIDDEN` | 403 | Not allowed |
| `NOT_FOUND` | 404 | Missing, or belongs to someone else |
| `EMAIL_EXISTS`, `LOCATION_IN_USE`, `INVALID_STATE`, `NOT_ELIGIBLE`, `NOT_CONNECTED` | 409 | Conflicts with current data |
| `RATE_LIMITED` | 429 | Too many sign-in or email attempts |
| `INTERNAL_ERROR` | 500 / 503 | Server problem, or Supabase unreachable |

## Public

| Method and path | Body | Response |
| --- | --- | --- |
| `GET /health` | | `{ ok: true }` (checks the database) |
| `POST /auth/register` | below | `201 { email }`; verification email sent |
| `POST /auth/login` | `email, password` | `{ token, user }` |
| `POST /auth/verify-email` | `token_hash` or `access_token`, `type` | `{ verified: true }` |
| `POST /auth/resend-verification` | `email` | `{ sent: true }` even if unknown |
| `POST /auth/forgot-password` | `email` | `{ sent: true }` even if unknown |
| `POST /auth/reset-password` | `token_hash` or `access_token`, `type`, `password` | `{ updated: true }` |
| `POST /auth/logout` | | `{ ok: true }` |

Registration body. `role` is `customer` or `collector` only.

```json
{ "role": "customer", "full_name": "", "email": "", "phone": "9876543210", "password": "at least 8, letter and number",
  "language": "en", "address": "", "area": "", "city": "Mumbai", "delivery_notes": "" }
```
Collectors send `start_location_text`, `capacity` (1–500) and `experience` instead of `delivery_notes`.

## Any signed-in user

| Method and path | Body | Response |
| --- | --- | --- |
| `GET /auth/me` | | `User` |
| `PUT /users/me` | any of `full_name, phone, address, area, city, delivery_notes, language` | `User` |
| `POST /users/me/email` | `email` | `{ sent: true }`; changes after the new address is confirmed |

```json
{ "id": 7, "role": "collector", "full_name": "", "email": "", "phone": "", "address": "", "area": "", "city": "",
  "delivery_notes": "", "language": "en", "email_verified": true, "account_status": "ACTIVE",
  "collector": { "id": 3, "approval_status": "APPROVED", "capacity": 6, "available": true,
                 "start_location_id": 1, "rejection_reason": "" } }
```
`collector` is present only for collectors. **`collector.id` is the collector ID** used everywhere else
(it is not the user ID). `approval_status`: `PENDING, APPROVED, REJECTED, SUSPENDED`.

## Locations and connections

Location: `{ id, name, type: HOME|STATION|OFFICE, lat, lng, owner_id }`. `owner_id` is `null` for shared network places.
`lat` (18.5–19.8) and `lng` (72.5–73.5) are numbers picked on the map; they are for display
only and do not affect travel times. Connection: `{ id, from_id, to_id, time_min, mode: WALK|CYCLE|TRAIN, blocked }`, two-way,
stored once with `from_id < to_id`.

| Method and path | Who | Notes |
| --- | --- | --- |
| `GET /locations` | customer, admin | Customer: own. Admin: all |
| `GET /locations/available` | customer | Own places and shared offices |
| `POST /locations`, `PUT /locations/:id` | customer, admin | `{ name, type, lat, lng }`. Customers: HOME or OFFICE, own only |
| `DELETE /locations/:id` | customer, admin | `LOCATION_IN_USE` if used by an order, collector or saved route |
| `GET /edges`, `POST /edges` | admin | `{ from_id, to_id, time_min, mode, blocked? }` |
| `PUT /edges/:id` | admin | Any subset, e.g. `{ "blocked": true }` |
| `DELETE /edges/:id` | admin | |

## Orders

| Method and path | Who | Notes |
| --- | --- | --- |
| `POST /orders` | customer | `pickup_location_id` (own HOME), `destination_location_id` (own or shared OFFICE), `quantity` 1–20, `delivery_date` (today or later), `preferred_time`, `deadline_time`, `instructions` |
| `GET /orders/my` | customer | |
| `GET /orders/:id` | customer (own), admin | |
| `POST /orders/:id/cancel` | customer | Only while `PENDING_APPROVAL` |

```json
{ "id": 12, "customer_id": 2, "pickup_location_id": 5, "destination_location_id": 9, "quantity": 2,
  "delivery_date": "2026-12-10", "preferred_time": "12:30", "deadline_time": "13:00", "instructions": "",
  "status": "ASSIGNED", "created_at": "", "approved_at": "", "rejection_reason": "", "collector_id": 3,
  "estimated_arrival": null, "stop_sequence": null, "can_cancel": false, "can_reassign": true,
  "pickup": {}, "destination": {},
  "customer": { "id": 2, "full_name": "", "phone": "", "email": "(admin only)" },
  "collector": { "id": 3, "full_name": "", "phone": "" },
  "history": [ { "status": "PENDING_APPROVAL", "at": "", "by_role": "customer" } ] }
```

Statuses: `PENDING_APPROVAL → APPROVED → ASSIGNED → ROUTE_PLANNED → PICKED_UP → OUT_FOR_DELIVERY → DELIVERED`,
plus `REJECTED`, `CANCELLED`.

## Admin

| Method and path | Notes |
| --- | --- |
| `GET /admin/dashboard` | `users, collectors, pending_collectors, orders, pending_orders, approved_orders, active_deliveries, completed_deliveries, available_collectors, recent_activity[]` |
| `GET /admin/users` | Customers with `order_count` |
| `PUT /admin/users/:id/status` | `{ status: ACTIVE or SUSPENDED }` (customers only) |
| `GET /admin/collectors` | Collector records |
| `POST /admin/collectors/:id/approve` | `{ start_location_id (shared place), capacity }`; also changes them later |
| `POST /admin/collectors/:id/reject` | `{ reason }`; pending only |
| `POST /admin/collectors/:id/suspend`, `/reactivate` | |
| `GET /admin/orders` | |
| `POST /admin/orders/:id/approve` | `NOT_CONNECTED` if pickup cannot reach destination |
| `POST /admin/orders/:id/reject` | `{ reason }` |
| `GET /admin/orders/:id/eligible-collectors` | Approved collectors with `eligible`, `reasons[]`, load for that date |
| `POST /admin/orders/:id/assign` | `{ collector_id }`; rechecked inside a locked transaction |

Collector record: `id, user_id, full_name, email, phone, address, area, city, email_verified, approval_status,
capacity, available, start_location_id, start_location, start_location_text, experience, rejection_reason,
assigned_orders, assigned_tiffins, remaining_capacity, created_at`.

Reasons: `NOT_APPROVED, SUSPENDED, UNAVAILABLE, NO_START, NO_CAPACITY, ORDER_STATE, ALREADY_ASSIGNED, NOT_CONNECTED`.

**Capacity** is the number of tiffin boxes a collector holds on one delivery date, counting every allocated order
that is not cancelled or rejected, including delivered ones.

## Route optimisation (admin)

`POST /optimize`

```json
{ "date": "2026-12-10", "start_time": "10:00", "use_two_opt": true, "order_ids": [12, 13], "collector_ids": [3, 4] }
```

The admin's assignments are never changed. Orders must be on that date, `ASSIGNED` or `ROUTE_PLANNED`, with their
collector selected. Collectors must be approved, available, within capacity and have a start. The whole run is one
transaction: on any failure nothing changes.

```json
{ "run_id": 3, "created_at": "", "delivery_date": "2026-12-10", "start_time": "10:00",
  "summary": { "naive_time": 69, "optimized_time": 54, "saved_min": 15, "saved_percent": 21.7,
               "collectors_used": 1, "orders_assigned": 2 },
  "routes": [ { "collector_id": 3, "collector_name": "", "start_location_id": 1, "order_ids": [12, 13],
      "tiffin_count": 3, "total_time": 54, "naive_time": 69,
      "stops": [ { "stop_order": 0, "location_id": 1, "arrival_min": 0, "action": "START", "order_ids": [] } ] } ],
  "warnings": [ { "order_id": 12, "collector_id": 3, "dest_id": 9, "arrival_min": 54, "deadline_min": 45, "delay_min": 9 } ] }
```

Times are minutes after `start_time`. `action`: `START, PICKUP, DROP, VIA`; every place passed through is listed.

| Method and path | Notes |
| --- | --- |
| `GET /runs` | `id, created_at, delivery_date, collector_count, tiffin_count, naive_time, optimized_time, saved_min, saved_percent` |
| `GET /runs/:id` | The same shape as the optimise response |

## Collector

Only `GET /collector/dashboard` works before approval.

| Method and path | Notes |
| --- | --- |
| `GET /collector/dashboard` | `approval_status, rejection_reason, capacity, available, assigned_orders, remaining_capacity, active_deliveries, completed_deliveries, today[]` |
| `PUT /collector/availability` | `{ available }` → `User` |
| `GET /collector/assignments`, `/assignments/:id` | Own orders only |
| `PUT /collector/assignments/:id/status` | `{ status, notes? }`; next step only: `PICKED_UP`, `OUT_FOR_DELIVERY`, `DELIVERED` |
| `GET /collector/route` | `{ route or null, start_location_id, locations[], edges[] }` |
| `GET /collector/history` | Own finished orders |
