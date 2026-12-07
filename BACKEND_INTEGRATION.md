# Snehbhoj – Frontend and Backend

The backend is in [`backend/`](backend/). The frontend calls only this Express API; it never talks to Supabase
directly and holds no Supabase keys.

| Read | For |
| --- | --- |
| [backend/README.md](backend/README.md) | Setup, Supabase, first admin, Render, tests, limitations |
| [backend/docs/API.md](backend/docs/API.md) | Every endpoint, payload and error code |
| [backend/docs/CONTRACT_REVIEW.md](backend/docs/CONTRACT_REVIEW.md) | What changed from the original proposal |

## Switching the frontend to the real API

```env
VITE_USE_MOCK=false
VITE_API_BASE_URL=https://your-service.onrender.com/api
```

Restart `npm run dev`, or redeploy on Vercel. The backend's `FRONTEND_URL` must be the frontend's exact address.

## Frontend conventions

- All server calls are in `src/services/api/index.js`; the HTTP client is `src/services/api/client.js`.
- The token is kept in `localStorage` ("Remember me") or `sessionStorage` and sent as `Authorization: Bearer`.
  A `401` on a signed-in request logs the user out.
- Email links land on `/verify-email` and `/reset-password`; the pages forward the link's parameters to the API.
- Role-based page guards are for convenience only. The backend enforces every permission.
- Users pick each place on a Leaflet map (OpenStreetMap tiles); its `lat`/`lng` are saved. Routes are drawn exactly in
  the order the backend returns. Travel times come from the admin's connections, not from the coordinates.

## Demo mode

`src/services/mock/` imitates permissions and statuses in the browser so screens can be explored without a server.
It stores no passwords, sends no email and calculates no routes. It is not security.
