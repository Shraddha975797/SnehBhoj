# Contract review: frontend and backend

The frontend's calls (`src/services/api/index.js`) were compared with the backend requirements. Request bodies and
response shapes are listed in [API.md](API.md); paths and bodies match what the frontend already sent.

## Database requirements found

Profiles (with role, language, account status), collectors, locations, connections, orders, one active assignment
per order, status history, audit log, and saved optimisation runs with routes, stops and warnings. Capacity needs
a per-day sum; ownership checks need `owner_id`, `customer_id` and `collector_id`.

## Mismatches and how they were settled

| Mismatch | Resolution |
| --- | --- |
| The backend brief first said no coordinates and no street map | Changed by the project owner: places are picked on a Leaflet map and `lat`/`lng` are stored. Travel times still come from connections |
| Demo counted capacity over active orders only | All allocated orders for the date, except cancelled and rejected |
| Open question: does the optimiser reassign orders? | No. It only orders each collector's own stops |
| Open question: who connects new customer places? | The admin. Orders cannot be approved while unconnected |
| Collector identity was unclear | `collector.id` (not the user ID) is used in assignments, routes and runs |
| Collector route had no connections | `GET /collector/route` also returns `edges` |
| New error codes | `NOT_CONNECTED`, `VALIDATION_ERROR`, `INTERNAL_ERROR`, `RATE_LIMITED`; translations added |
| New eligibility reasons | `SUSPENDED`, `NOT_CONNECTED`, `ALREADY_ASSIGNED`; translations added |

## Choices that differ from the brief

- **Data access uses a direct PostgreSQL connection** (`DATABASE_URL`) rather than the Supabase data client, so
  that multi-step operations are real transactions with row locks. Supabase is still the database and handles Auth.
- **`SUPABASE_JWT_SECRET` is not needed**: tokens are verified by Supabase.
- **A suspended collector** is stored as a separate flag, so reactivating restores the earlier approval. The API
  reports it as `approval_status: "SUSPENDED"`.
- **Reassignment** is allowed while an order is `ASSIGNED`, not after its route is planned.
- **Handlers** are in `routes/index.js` instead of a separate controllers folder.
