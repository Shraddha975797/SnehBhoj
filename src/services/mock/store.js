// Demo-mode storage (VITE_USE_MOCK=true). Everything stays in this browser.
// It holds no sample orders or places: only three demo accounts, plus what you enter.
// No passwords are ever stored.

const KEY = 'snehbhoj-demo-v1';
const OLD_KEY = 'tiffin-trail-mock-db-v2'; // locations entered before accounts existed

const account = (id, role, full_name, email, extra = {}) => ({
  id,
  role,
  full_name,
  email,
  phone: `+9190000000${String(id).padStart(2, '0')}`,
  address: 'Demo address',
  area: 'Demo area',
  city: 'Mumbai',
  delivery_notes: '',
  language: 'en',
  email_verified: true,
  account_status: 'ACTIVE',
  demo: true,
  created_at: new Date().toISOString(),
  ...extra,
});

function initialState() {
  const state = {
    users: [
      account(1, 'admin', 'Demo Admin', 'admin@demo.snehbhoj'),
      account(2, 'customer', 'Demo Customer', 'customer@demo.snehbhoj'),
      account(3, 'collector', 'Demo Collector', 'collector@demo.snehbhoj', {
        collector: { approval_status: 'APPROVED', capacity: 8, start_location_id: null, start_location_text: '', experience: '', available: true },
      }),
    ],
    locations: [],
    edges: [],
    orders: [],
  };
  try {
    const old = JSON.parse(window.localStorage.getItem(OLD_KEY));
    if (old?.locations) {
      state.locations = old.locations.map((l) => ({ ...l, owner_id: null }));
      state.edges = old.edges ?? [];
    }
  } catch {
    /* nothing to carry over */
  }
  return state;
}

function load() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* unreadable: start again */
  }
  return initialState();
}

export const db = { state: load() };

export function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(db.state));
  } catch {
    /* demo still works for this visit */
  }
}

export const nextId = (items) => items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
