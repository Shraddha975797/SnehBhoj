// Admin dashboard figures and customer accounts.
import * as users from '../repositories/user.repository.js';
import { notFound, forbidden } from '../utils/errors.js';

export async function dashboard(db) {
  const counts = await db.one(`
    select
      (select count(*) from profiles where role = 'customer')::int as users,
      (select count(*) from collectors)::int as collectors,
      (select count(*) from collectors where approval_status = 'PENDING')::int as pending_collectors,
      (select count(*) from tiffin_orders)::int as orders,
      (select count(*) from tiffin_orders where status = 'PENDING_APPROVAL')::int as pending_orders,
      (select count(*) from tiffin_orders where status = 'APPROVED')::int as approved_orders,
      (select count(*) from tiffin_orders where status in ('ASSIGNED','ROUTE_PLANNED','PICKED_UP','OUT_FOR_DELIVERY'))::int as active_deliveries,
      (select count(*) from tiffin_orders where status = 'DELIVERED')::int as completed_deliveries,
      (select count(*) from collectors where approval_status = 'APPROVED' and not suspended and available)::int as available_collectors`);

  const recent_activity = await db.rows(`
    (select case when h.new_status = 'PENDING_APPROVAL' then 'ORDER_PLACED' else 'ORDER_STATUS' end as type,
            h.changed_at as at, h.order_id, h.new_status as status, p.full_name as name
     from delivery_status_history h
     join tiffin_orders o on o.id = h.order_id
     join profiles p on p.public_id = o.customer_id
     order by h.changed_at desc limit 8)
    union all
    (select 'USER_REGISTERED', created_at, null, null, full_name from profiles where role <> 'admin' order by created_at desc limit 8)
    order by at desc limit 8`);

  return { ...counts, recent_activity };
}

export async function customers(db) {
  const rows = await db.rows(`
    select p.*, (select count(*) from tiffin_orders o where o.customer_id = p.public_id)::int as order_count
    from profiles p where p.role = 'customer' order by p.public_id`);
  const result = [];
  for (const row of rows) result.push({ ...(await users.toApiUser(db, row)), order_count: row.order_count, created_at: row.created_at });
  return result;
}

export async function setAccountStatus(db, admin, id, status) {
  const profile = await users.findByPublicId(db, id);
  if (!profile) throw notFound('User');
  if (profile.role !== 'customer') throw forbidden('Only customer accounts are managed here.');
  await db.tx(async (t) => {
    await t.rows('update profiles set account_status = $2 where public_id = $1', [id, status]);
    await users.audit(t, admin.public_id, `ACCOUNT_${status}`, 'profile', id);
  });
  return users.toApiUser(db, await users.findByPublicId(db, id));
}
