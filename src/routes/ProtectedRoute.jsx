import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loading } from '../components/common/Feedback';
import { useAuth } from '../contexts/AuthContext';

// Keeps screens away from the wrong people. This is for navigation only:
// the backend must enforce every permission itself.
export default function ProtectedRoute({ role }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();

  if (loading) return <div className="wrap page"><Loading /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: pathname }} />;
  if (!user.email_verified) return <Navigate to="/verify-email" replace state={{ email: user.email }} />;
  if (user.role !== role) return <Navigate to="/unauthorized" replace />;
  return <Outlet />;
}
