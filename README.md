# Snehbhoj

**Dabbawala Route Optimizer** — *Smarter Routes. Faster Deliveries.*

An MCA Data Structures and Algorithms group project: tiffin ordering, approval, collector allocation, route
planning and delivery updates, in **English and Hindi**, for three roles (customer, admin, collector).

| Part | Where | Hosted on |
| --- | --- | --- |
| Frontend (React + Vite) | this folder | Vercel |
| Backend (Express, Supabase, hand-written DSA) | [backend/](backend/README.md) | Render |

See [BACKEND_INTEGRATION.md](BACKEND_INTEGRATION.md) for how they connect.

## Demo mode

Without a backend the frontend runs in **demo mode** (a banner says so). Open the login page and choose a
demo account for any role. Data stays in your browser. Demo mode sends no email, keeps registered accounts
unverified, stores no passwords and cannot calculate routes.

A full walk-through: as **admin**, add a station and an office on *Network map* and set the demo collector's
starting location under *Collectors → Approved*. As **customer**, save a home, then place an order. As **admin**,
approve it and allocate the collector. As **collector**, update its status. As **customer**, see the progress.

## Run the frontend

Requires Node.js 18+ (the backend needs 22+).

```bash
npm install
npm run dev
```

Open the URL Vite prints (normally http://localhost:5173). Other scripts: `npm run build` and `npm run preview`.

| Setting | Meaning |
| --- | --- |
| `VITE_USE_MOCK=true` (default) | Demo mode, no server |
| `VITE_USE_MOCK=false` | Calls the API at `VITE_API_BASE_URL` (default `http://localhost:5000/api`) |

Copy `.env.example` to `.env` to change these, then restart `npm run dev`.
Deployment steps are in [DEPLOYMENT.md](DEPLOYMENT.md) and [backend/README.md](backend/README.md).

## Areas and addresses

| Area | Addresses |
| --- | --- |
| Public | `/`, `/about`, `/how-it-works`, `/features`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password` |
| Customer | `/customer` + `orders`, `orders/new`, `orders/:id`, `locations`, `history`, `profile` |
| Admin | `/admin` + `orders`, `collectors`, `users`, `network`, `routes`, `deliveries`, `reports` |
| Collector | `/collector` + `assignments`, `route`, `history`, `profile` |

## Languages

All interface text is in `src/locales/en/translation.json` and `src/locales/hi/translation.json`. Add every new
string to both and use `t('...')` in components. Names and data people type are not translated.

## Photographs

Copy files into `public/assets/images/` using the names in
[public/assets/images/README.md](public/assets/images/README.md). Shapes and descriptions are in
`src/config/images.js`.

## Maps

Leaflet, React Leaflet and OpenStreetMap tiles with attribution (meant for light use). Users pick places on the map.
Route lines follow the backend's stop order. Walking and cycling legs are drawn along roads using the free OSRM
servers run by FOSSGIS (light use only; the leg's coordinates are sent there). Train legs are traced in the browser over
railway tracks saved in public/data/mumbai-rail.json (OpenStreetMap, ODbL; covers roughly Churchgate to Borivali). Any leg
that cannot be traced is a straight line. This is display only: travel times come from the connections the admin enters, not from
distance on the map.

## Structure

```
src/
  components/  common, forms, layout, locations, map, orders, results
  pages/       public, auth, customer, admin, collector, shared
  routes/      AppRoutes, ProtectedRoute
  services/    api (real endpoints), mock (demo mode only)
  contexts/    Auth, Toast
  hooks/       useResource, useFormState, useTheme
  locales/     en, hi
  config/      images.js
  styles/      variables, global, site, map, roles
backend/       the API (see backend/README.md)
```
