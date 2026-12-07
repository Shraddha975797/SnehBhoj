# Snehbhoj – Deploying the Frontend

The project hosts the **frontend on Vercel**, the **backend on Render** and the data in **Supabase**. Steps for hosting
the frontend on Render instead are kept below as an alternative. This covers the frontend. **For the backend and
Supabase, follow [backend/README.md](backend/README.md).** Hosting dashboards change over time, so button and field names
may differ slightly.

## Before you start

1. The backend is deployed and you know its public address, for example `https://your-backend.example.com/api`.
   (The frontend can be deployed earlier, but nothing will load or save until the backend is reachable.)
2. The project is in a GitHub repository. Commit `package.json` and `package-lock.json`.
   `node_modules`, `dist` and `.env` are already listed in `.gitignore`.

## Environment variables (both hosts)

Add these in the hosting dashboard **before** building:

| Name | Value |
| --- | --- |
| `VITE_USE_MOCK` | `false` |
| `VITE_API_BASE_URL` | Your backend address including `/api`, with `https://` |

- If `VITE_USE_MOCK` is missing, the site runs in **mock mode**: data stays in each visitor's browser and the screen
  does not say so.
- If `VITE_API_BASE_URL` is missing, the site tries `http://localhost:5000/api`, which will not work for visitors.
- The values are built into the site. **After changing them, redeploy.**
- They are visible to anyone using the site, so never put passwords or secret keys in a `VITE_` variable.

## Option A: Vercel

1. **Add New → Project**, then import the GitHub repository.
2. Framework preset: **Vite**. Build command `npm run build`, output directory `dist`.
   If the frontend is in a subfolder of the repository, set that folder as the **Root Directory**.
3. Add the two environment variables.
4. **Deploy**.

Page refresh is handled by [vercel.json](vercel.json), which is already in the project.

## Option B: Render

1. **New → Static Site**, then connect the GitHub repository.
2. Build command `npm install && npm run build`, publish directory `dist`.
   If the frontend is in a subfolder, set it as the **Root Directory**.
3. Add the two environment variables.
4. Create the site.
5. In the site's **Redirects/Rewrites** settings, add this rule (`vercel.json` has no effect on Render):

   | Source | Destination | Action |
   | --- | --- | --- |
   | `/*` | `/index.html` | **Rewrite** |

## Backend

Follow [backend/README.md](backend/README.md): Supabase setup (redirect URLs and email sending), migrations, the
first admin, and the Render service. The API must use `https://`, and its `FRONTEND_URL` must be this site's exact
address. Vercel preview deployments have different addresses and are refused unless added.

The map uses public OpenStreetMap tiles, which need visible attribution (included) and are meant for light use.

## After deploying

1. Open `/login` directly and refresh. It should load, not show "404".
2. With the real API, check that no demo banner appears and that requests reach your backend.
3. Register a customer and a collector, and confirm the verification emails arrive.
4. Run the workflow: order → admin approval → allocation → optimisation → collector updates → customer sees them.
5. Check both languages on a phone.
