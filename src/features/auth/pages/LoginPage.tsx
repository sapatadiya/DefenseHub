import { KeyRound } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { env } from '@/config/env';
import { LoginForm } from '../components/LoginForm';
import { useSessionStore } from '../store/sessionStore';

export function LoginPage() {
  const hasSession = useSessionStore((state) => state.sessions.length > 0);

  // Once at least one server accepted the credentials the store has sessions → go to dashboard.
  if (hasSession) return <Navigate to="/" replace />;

  return (
    <main className="login-page">
      <section className="card login-card">
        <div className="brand">
          <span className="key-badge key-badge-lg">
            <KeyRound size={28} />
          </span>
          <h1>GuardHub</h1>
          <p>Sign in once to access the Guard Keys of all your servers.</p>
        </div>

        <LoginForm />

        <p className="login-footnote">
          Signs in to {env.servers.length} server{env.servers.length === 1 ? '' : 's'} at once.
          Access is granted if at least one server accepts your credentials.
        </p>
      </section>
    </main>
  );
}
