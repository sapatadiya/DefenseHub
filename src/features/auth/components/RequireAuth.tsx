import { Navigate, Outlet } from 'react-router-dom';
import { useSessionStore } from '../store/sessionStore';

/** Route guard: renders child routes only when the user holds at least one server session. */
export function RequireAuth() {
  const hasSession = useSessionStore((state) => state.sessions.length > 0);
  return hasSession ? <Outlet /> : <Navigate to="/login" replace />;
}
