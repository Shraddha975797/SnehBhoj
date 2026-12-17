-- Full schema for Snehbhoj. Paste all of it into the Supabase SQL Editor of a NEW project and click Run.
-- Do not also run 'npm run migrate' on the same database.

-- Snehbhoj schema for Supabase PostgreSQL.
-- Places have a name, a type and a position picked on the map. Travel times live on edges.
--
-- The browser never talks to these tables: only the Express API does, over its own
-- database connection. Row Level Security is on with no policies, so Supabase's public
-- (anon) and signed-in (authenticated) keys can read and write nothing.

create table profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  public_id      integer generated always as identity unique, -- the id the API shows
  full_name      text not null check (char_length(full_name) between 1 and 120),
  email          text not null,
  phone          text not null check (phone ~ '^\+91[6-9][0-9]{9}$'),
  role           text not null check (role in ('customer', 'admin', 'collector')),
  address        text not null default '',
  area           text not null default '',
  city           text not null default '',
  delivery_notes text not null default '',
  language       text not null default 'en' check (language in ('en', 'hi')),
  account_status text not null default 'ACTIVE' check (account_status in ('ACTIVE', 'SUSPENDED')),
  email_verified boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index profiles_email_key on profiles (lower(email));

create table locations (
  id         integer generated always as identity primary key,
  name       text not null check (char_length(name) between 1 and 120),
  type       text not null check (type in ('HOME', 'STATION', 'OFFICE')),
  owner_id   integer references profiles (public_id) on delete cascade, -- null = shared network
  -- position picked on the map (Mumbai region); used for display, not for travel times
  lat        double precision not null check (lat between 18.5 and 19.8),
  lng        double precision not null check (lng between 72.5 and 73.5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index locations_owner_name_key on locations (coalesce(owner_id, 0), lower(name));
create index locations_owner_idx on locations (owner_id);

create table edges (
  id         integer generated always as identity primary key,
  from_id    integer not null references locations (id) on delete cascade,
  to_id      integer not null references locations (id) on delete cascade,
  time_min   integer not null check (time_min between 1 and 1440),
  mode       text not null check (mode in ('WALK', 'CYCLE', 'TRAIN')),
  blocked    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- one canonical row per two-way connection; also rejects self-connections
  constraint edges_canonical check (from_id < to_id),
  constraint edges_pair_key unique (from_id, to_id)
);

create table collectors (
  id                  integer generated always as identity primary key,
  user_id             integer not null unique references profiles (public_id) on delete cascade,
  approval_status     text not null default 'PENDING' check (approval_status in ('PENDING', 'APPROVED', 'REJECTED')),
  suspended           boolean not null default false,
  capacity            integer not null check (capacity between 1 and 500), -- tiffin boxes per delivery day
  available           boolean not null default true,
  start_location_id   integer references locations (id),
  start_location_text text not null default '',
  experience          text not null default '',
  rejection_reason    text not null default '',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table tiffin_orders (
  id                      integer generated always as identity primary key,
  customer_id             integer not null references profiles (public_id),
  pickup_location_id      integer not null references locations (id),
  destination_location_id integer not null references locations (id),
  quantity                integer not null check (quantity between 1 and 20),
  delivery_date           date not null,
  preferred_time          time not null,
  deadline_time           time not null,
  instructions            text not null default '',
  status                  text not null default 'PENDING_APPROVAL' check (status in (
    'PENDING_APPROVAL', 'APPROVED', 'ASSIGNED', 'ROUTE_PLANNED', 'PICKED_UP',
    'OUT_FOR_DELIVERY', 'DELIVERED', 'REJECTED', 'CANCELLED')),
  approved_at             timestamptz,
  rejection_reason        text not null default '',
  collector_id            integer references collectors (id),
  estimated_arrival       timestamptz,
  stop_sequence           integer,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint orders_times check (preferred_time <= deadline_time),
  constraint orders_ends check (pickup_location_id <> destination_location_id),
  constraint orders_collector_status check (
    collector_id is not null or status in ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED'))
);
create index orders_customer_idx on tiffin_orders (customer_id);
create index orders_collector_date_idx on tiffin_orders (collector_id, delivery_date);
create index orders_status_idx on tiffin_orders (status);

create table collector_assignments (
  id            integer generated always as identity primary key,
  order_id      integer not null references tiffin_orders (id) on delete cascade,
  collector_id  integer not null references collectors (id),
  assigned_by   integer not null references profiles (public_id),
  assigned_at   timestamptz not null default now(),
  reassigned_at timestamptz,
  active        boolean not null default true
);
create unique index one_active_assignment on collector_assignments (order_id) where active;

create table delivery_status_history (
  id              integer generated always as identity primary key,
  order_id        integer not null references tiffin_orders (id) on delete cascade,
  previous_status text,
  new_status      text not null,
  changed_by      integer not null references profiles (public_id),
  changed_at      timestamptz not null default clock_timestamp(),
  notes           text not null default ''
);
create index history_order_idx on delivery_status_history (order_id);

-- approvals, suspensions and other admin actions that are not order status changes
create table audit_log (
  id         integer generated always as identity primary key,
  actor_id   integer references profiles (public_id),
  action     text not null,
  entity     text not null,
  entity_id  integer not null,
  details    jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table optimization_runs (
  id              integer generated always as identity primary key,
  delivery_date   date not null,
  start_time      time not null,
  use_two_opt     boolean not null,
  created_by      integer not null references profiles (public_id),
  naive_time      integer not null,
  optimized_time  integer not null,
  saved_min       integer not null,
  saved_percent   numeric(6, 1) not null,
  collectors_used integer not null,
  orders_assigned integer not null,
  created_at      timestamptz not null default now()
);

create table optimized_routes (
  id                integer generated always as identity primary key,
  run_id            integer not null references optimization_runs (id) on delete cascade,
  collector_id      integer not null references collectors (id),
  collector_name    text not null,
  start_location_id integer not null references locations (id),
  total_time        integer not null,
  naive_time        integer not null,
  tiffin_count      integer not null,
  unique (run_id, collector_id)
);

create table route_orders (
  route_id integer not null references optimized_routes (id) on delete cascade,
  order_id integer not null references tiffin_orders (id),
  position integer not null,
  primary key (route_id, order_id)
);

create table route_stops (
  id          integer generated always as identity primary key,
  route_id    integer not null references optimized_routes (id) on delete cascade,
  stop_order  integer not null,
  location_id integer not null references locations (id),
  action      text not null check (action in ('START', 'PICKUP', 'DROP', 'VIA')),
  arrival_min integer not null,
  unique (route_id, stop_order)
);

create table route_stop_orders (
  stop_id  integer not null references route_stops (id) on delete cascade,
  order_id integer not null references tiffin_orders (id),
  position integer not null,
  primary key (stop_id, order_id)
);

create table run_warnings (
  id           integer generated always as identity primary key,
  run_id       integer not null references optimization_runs (id) on delete cascade,
  order_id     integer not null references tiffin_orders (id),
  collector_id integer not null references collectors (id),
  dest_id      integer not null references locations (id),
  arrival_min  integer not null,
  deadline_min integer not null,
  delay_min    integer not null
);

create function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on profiles for each row execute function touch_updated_at();
create trigger locations_touch before update on locations for each row execute function touch_updated_at();
create trigger edges_touch before update on edges for each row execute function touch_updated_at();
create trigger collectors_touch before update on collectors for each row execute function touch_updated_at();
create trigger orders_touch before update on tiffin_orders for each row execute function touch_updated_at();

alter table profiles enable row level security;
alter table locations enable row level security;
alter table edges enable row level security;
alter table collectors enable row level security;
alter table tiffin_orders enable row level security;
alter table collector_assignments enable row level security;
alter table delivery_status_history enable row level security;
alter table audit_log enable row level security;
alter table optimization_runs enable row level security;
alter table optimized_routes enable row level security;
alter table route_orders enable row level security;
alter table route_stops enable row level security;
alter table route_stop_orders enable row level security;
alter table run_warnings enable row level security;

-- belt and braces: Supabase's browser roles get no table privileges at all
revoke all on all tables in schema public from anon, authenticated;
