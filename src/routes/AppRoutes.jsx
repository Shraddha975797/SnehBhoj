import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import { AdminLayout, PublicLayout, RoleLayout } from '../components/layout/Layouts';
import { About, Features, Home, HowItWorks } from '../pages/public/PublicPages';
import { ForgotPassword, Login, Register, ResetPassword, Unauthorized, VerifyEmail } from '../pages/auth/AuthPages';

// Role areas load on demand, so visitors do not download dashboards or the map library.
const from = (loader, name) => lazy(() => loader().then((module) => ({ default: module[name] })));
const customer = () => import('../pages/customer/CustomerPages');
const adminOrders = () => import('../pages/admin/AdminOrders');
const adminPeople = () => import('../pages/admin/AdminPeople');
const adminOps = () => import('../pages/admin/AdminOperations');
const collector = () => import('../pages/collector/CollectorPages');
const Profile = lazy(() => import('../pages/shared/Profile'));

const CustomerDashboard = from(customer, 'CustomerDashboard');
const NewOrder = from(customer, 'NewOrder');
const MyOrders = from(customer, 'MyOrders');
const CustomerOrderDetails = from(customer, 'CustomerOrderDetails');
const CustomerLocations = from(customer, 'CustomerLocations');
const AdminDashboard = from(adminOps, 'AdminDashboard');
const AdminOrders = from(adminOrders, 'AdminOrders');
const AdminOrderDetails = from(adminOrders, 'AdminOrderDetails');
const AllocateCollector = from(adminOrders, 'AllocateCollector');
const AdminCollectors = from(adminPeople, 'AdminCollectors');
const AdminUsers = from(adminPeople, 'AdminUsers');
const AdminNetwork = from(adminOps, 'AdminNetwork');
const AdminRoutes = from(adminOps, 'AdminRoutes');
const AdminDeliveries = from(adminOps, 'AdminDeliveries');
const AdminReports = from(adminOps, 'AdminReports');
const CollectorDashboard = from(collector, 'CollectorDashboard');
const CollectorAssignments = from(collector, 'CollectorAssignments');
const CollectorAssignment = from(collector, 'CollectorAssignment');
const CollectorRoutePage = from(collector, 'CollectorRoutePage');
const CollectorHistory = from(collector, 'CollectorHistory');

// addresses from the earlier version of the site
const MOVED = {
  dashboard: '/admin', 'map-setup': '/admin/network', 'tiffin-orders': '/admin/orders', collectors: '/admin/collectors',
  'route-results': '/admin/routes', 'run-history': '/admin/reports',
};

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="how-it-works" element={<HowItWorks />} />
        <Route path="features" element={<Features />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="unauthorized" element={<Unauthorized />} />
      </Route>

      <Route path="customer" element={<ProtectedRoute role="customer" />}>
        <Route element={<RoleLayout area="customer" />}>
          <Route index element={<CustomerDashboard />} />
          <Route path="orders/new" element={<NewOrder />} />
          <Route path="orders" element={<MyOrders />} />
          <Route path="orders/:id" element={<CustomerOrderDetails />} />
          <Route path="locations" element={<CustomerLocations />} />
          <Route path="history" element={<MyOrders history />} />
          <Route path="profile" element={<Profile />} />
        </Route>
      </Route>

      <Route path="admin" element={<ProtectedRoute role="admin" />}>
        <Route element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="orders/:id" element={<AdminOrderDetails />} />
          <Route path="orders/:id/assign" element={<AllocateCollector />} />
          <Route path="collectors" element={<AdminCollectors />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="network" element={<AdminNetwork />} />
          <Route path="routes" element={<AdminRoutes />} />
          <Route path="deliveries" element={<AdminDeliveries />} />
          <Route path="reports" element={<AdminReports />} />
        </Route>
      </Route>

      <Route path="collector" element={<ProtectedRoute role="collector" />}>
        <Route element={<RoleLayout area="collector" />}>
          <Route index element={<CollectorDashboard />} />
          <Route path="assignments" element={<CollectorAssignments />} />
          <Route path="assignments/:id" element={<CollectorAssignment />} />
          <Route path="route" element={<CollectorRoutePage />} />
          <Route path="history" element={<CollectorHistory />} />
          <Route path="profile" element={<Profile />} />
        </Route>
      </Route>

      {Object.entries(MOVED).map(([path, to]) => (
        <Route key={path} path={path} element={<Navigate to={to} replace />} />
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
