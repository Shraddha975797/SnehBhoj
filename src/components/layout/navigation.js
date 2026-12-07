// One list of destinations per audience. Labels are translation keys.
const link = (to, label, end = false) => ({ to, label, end });

export const NAVIGATION = {
  public: [link('/', 'nav.home', true), link('/about', 'nav.about'), link('/how-it-works', 'nav.how'), link('/features', 'nav.features')],
  customer: [
    link('/customer', 'nav.dashboard', true),
    link('/customer/orders/new', 'nav.newOrder'),
    link('/customer/orders', 'nav.myOrders', true),
    link('/customer/locations', 'nav.locations'),
    link('/customer/history', 'nav.history'),
    link('/customer/profile', 'nav.profile'),
  ],
  collector: [
    link('/collector', 'nav.dashboard', true),
    link('/collector/assignments', 'nav.assignments'),
    link('/collector/route', 'nav.route'),
    link('/collector/history', 'nav.history'),
    link('/collector/profile', 'nav.profile'),
  ],
  admin: [
    link('/admin', 'nav.dashboard', true),
    link('/admin/orders', 'nav.orders'),
    link('/admin/collectors', 'nav.collectors'),
    link('/admin/users', 'nav.users'),
    link('/admin/network', 'nav.network'),
    link('/admin/routes', 'nav.routes'),
    link('/admin/deliveries', 'nav.deliveries'),
    link('/admin/reports', 'nav.reports'),
  ],
};
