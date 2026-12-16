import { useEffect, useMemo } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { env } from '@/config/env';
import { useSessionStore } from '@/features/auth/store/sessionStore';
import { GuardKeyCard } from '../components/GuardKeyCard';

const EXPIRY_CHECK_MS = 60_000;

export function DashboardPage() {
  const sessions = useSessionStore((state) => state.sessions);
  const clearSessions = useSessionStore((state) => state.clearSessions);
  const pruneExpired = useSessionStore((state) => state.pruneExpired);

  // Sessions whose token expired are removed automatically (and their connections closed).
  useEffect(() => {
    const timer = setInterval(pruneExpired, EXPIRY_CHECK_MS);
    return () => clearInterval(timer);
  }, [pruneExpired]);

  // Keep the order defined in VITE_SERVERS; skip sessions for servers no longer configured.
  const cards = useMemo(
    () =>
      env.servers.flatMap((server) => {
        const session = sessions.find((item) => item.serverId === server.id);
        return session ? [{ server, session }] : [];
      }),
    [sessions],
  );

  return (
    <>
      <AppHeader
        connectedCount={cards.length}
        totalServers={env.servers.length}
        userName={cards[0]?.session.user.name}
        onLogoutAll={clearSessions}
      />
      <main className="dashboard">
        <div className="key-grid">
          {cards.map(({ server, session }) => (
            <GuardKeyCard key={server.id} server={server} session={session} />
          ))}
        </div>
      </main>
    </>
  );
}
