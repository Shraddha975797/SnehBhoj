# Snehbhoj API

Node.js + Express REST API for the Dabbawala Route Optimizer. Data is in Supabase PostgreSQL, sign-in is
Supabase Auth, and route planning uses data structures written for this project.

- Endpoints and payloads: [docs/API.md](docs/API.md)
- How it compares with what the frontend first assumed: [docs/CONTRACT_REVIEW.md](docs/CONTRACT_REVIEW.md)

> **Test status.** The tests run the real app against a real temporary PostgreSQL server. Supabase Auth is
> replaced by a stand-in (`tests/helpers/fakeAuth.js`). **Nothing has yet been run against a real Supabase
> project**, so do the checks in "First run on Supabase" before relying on it.

## Requirements

Node.js **22 or newer** (the Supabase library requires it).

## Set up Supabase

1. Create a project.
2. **Authentication → Sign In / Providers → Email:** keep "Confirm email" on.
3. **Authentication → URL Configuration:** set the Site URL to the frontend address. Add these redirect URLs for
   the deployed address and for `http://localhost:5173`: `/verify-email`, `/reset-password`.
4. **Email sending:** Supabase's built-in sender is only for trying things out (very low limits, and it may only
   deliver to your project team's addresses). Set up your own SMTP provider before real users register.
5. Copy the project URL, the anon key, the service-role key, and the **Session pooler** connection string.
   Use the pooler string: the direct database address is IPv6-only, which Render cannot reach.
   Do not add `?sslmode=...` to it.

## Run locally

```bash
cd backend
npm install
cp .env.example .env      # then fill it in
npm run migrate           # creates the tables
npm run create-admin      # asks for name, email, mobile and password
npm run dev               # http://localhost:5000/api/health
```

Then start the frontend with `VITE_USE_MOCK=false` and `VITE_API_BASE_URL=http://localhost:5000/api`.

`database/schema.sql` is the whole schema in one file, for reading or for pasting into the SQL editor of an empty
project. Use it **or** `npm run migrate`, not both. `database/seed/demo-network.sql` optionally adds a few
stations, offices and connections.

## Environment variables

| Name | Required | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | Session pooler connection string (secret) |
| `SUPABASE_URL` | yes | Project URL |
| `SUPABASE_ANON_KEY` | yes | Public key, used for sign-up and sign-in |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **Secret.** Bypasses Row Level Security |
| `FRONTEND_URL` | yes | Exact frontend origin(s), comma separated; the first is used in email links |
| `PORT` | no | Default 5000 (Render sets it) |
| `AUTH_RATE_LIMIT` | no | Attempts per 15 minutes on sign-in endpoints (default 20) |
| `DATABASE_CA_CERT` | no | Supabase's CA certificate. Without it the connection is encrypted but the server is not verified |

`SUPABASE_JWT_SECRET` is not used: each token is checked by asking Supabase.

## Deploy on Render

1. Run `npm run migrate` and `npm run create-admin` once from your computer, using the production values.
2. Render → **New → Web Service** → connect the GitHub repository.
3. Root Directory `backend`. Build command `npm ci --omit=dev`. Start command `npm start`.
4. Add the environment variables above, plus `NODE_VERSION=22` and `NODE_ENV=production`.
   `FRONTEND_URL` is the Vercel address with no trailing slash.
5. Health check path: `/api/health`.
6. On Vercel set `VITE_USE_MOCK=false` and `VITE_API_BASE_URL=https://<service>.onrender.com/api`, then redeploy.

Free services sleep when idle, so open the site a few minutes before a demo. Free Supabase projects can be paused.

## First run on Supabase

Check these by hand, because the automated tests cannot:

1. Register a customer and a collector. Do both verification emails arrive, and do the links open the site and verify?
2. "Forgot password": does the link open the reset page and change the password?
3. Change the email on a profile and confirm the new address.
4. Log in as the admin and run: order → approve → allocate → optimise → collector updates → customer sees Delivered.

## Tests

```bash
npm test            # everything (starts its own PostgreSQL; the first run needs `npm install` with dev packages)
npm run test:unit   # data structures and helpers only
```

## Structure

```
src/
  config/        environment, database, Supabase Auth adapter
  middleware/    authentication, roles, validation, errors
  routes/        every endpoint and who may call it
  services/      business rules (one file per area)
  repositories/  SQL (always parameterised)
  dsa/           Graph, MinHeap, HashMap, Queue, Stack, Dijkstra, planner
  utils/
database/        migrations, schema.sql, optional seed
scripts/         migrate, create-admin
tests/           unit, integration, api
```

The thin per-endpoint handlers live in `routes/index.js`; there is no separate controller layer.

## Route planning

| Part | What it does | Cost |
| --- | --- | --- |
| `Graph` | Adjacency list; blocked connections are skipped | |
| `HashMap` | Separate chaining, resizes at 0.75 | O(1) average |
| `MinHeap` | Binary heap priority queue | O(log n) |
| `Queue`, `Stack` | Linked list queue; stack for rebuilding paths | O(1) |
| `dijkstra` | Shortest travel times | O((V + E) log V) |
| `distanceMatrix` | One Dijkstra per source, cached for one run | |
| `nearestNeighbour` | Next closest stop whose pickup is done | O(k² log k) |
| `twoOpt` | Reverses sections that shorten the route, never delivering before pickup | O(k³) per pass |
| `routePlanner` | Per collector: plan, compare with the naive order, warnings | |

The naive baseline serves orders in creation order, pickup then drop. If the heuristic comes out longer than the
baseline, the planner improves the baseline instead, so a result is never worse than naive.

## Limitations

- **Heuristic, not optimal.** 2-opt cannot, for example, swap two whole pickup-and-drop blocks.
- **Deadlines only raise warnings.** They break ties but do not force an order. `preferred_time` is stored and shown
  but not used by the planner.
- **Capacity** is tiffin boxes per collector per delivery day, not how many are carried at one moment.
- **A planned order cannot be reassigned.** Only `APPROVED` and `ASSIGNED` orders can be given to a collector. If a
  collector is suspended or unavailable after planning, their planned orders stay with them.
- **Re-optimising** must include every order already planned for the selected collector that day, and is refused
  once that collector has picked something up.
- **Sessions expire** after Supabase's access-token lifetime (1 hour by default) and the frontend does not refresh
  them, so users sign in again. The lifetime can be raised in Supabase.
- **Logout** asks Supabase to end the session; an already copied token may keep working until it expires.
- Email links using a `code` parameter (PKCE) are not supported; Supabase's default links work with this setup.
- Server messages are in English. Common error codes are translated by the frontend.
