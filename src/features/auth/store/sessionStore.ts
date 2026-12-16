import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { findServer } from '@/config/env';
import { isExpired } from '@/lib/date';
import type { ServerSession } from '@/types/session';

interface SessionState {
  sessions: ServerSession[];
  /** Replace all sessions (called after a successful multi-server login). */
  setSessions: (sessions: ServerSession[]) => void;
  /** Log out of a single server. */
  removeSession: (serverId: string) => void;
  /** Log out of every server. */
  clearSessions: () => void;
  /** Drop sessions whose token expired. */
  pruneExpired: () => void;
}

const isUsable = (session: ServerSession) =>
  Boolean(session.token) && !isExpired(session.expiration) && Boolean(findServer(session.serverId));

/**
 * Persisted (localStorage) so a page refresh keeps the user signed in.
 * Only tokens + minimal profile info are stored; the password is never persisted.
 */
export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      sessions: [],
      setSessions: (sessions) => set({ sessions }),
      removeSession: (serverId) =>
        set((state) => ({ sessions: state.sessions.filter((s) => s.serverId !== serverId) })),
      clearSessions: () => set({ sessions: [] }),
      pruneExpired: () =>
        set((state) => {
          const sessions = state.sessions.filter(isUsable);
          return sessions.length === state.sessions.length ? state : { sessions };
        }),
    }),
    {
      name: 'guardhub.sessions',
      version: 1,
      partialize: (state) => ({ sessions: state.sessions }),
      // Drop expired / unknown-server sessions as soon as the store is rehydrated.
      merge: (persisted, current) => {
        const stored = (persisted as Partial<SessionState> | undefined)?.sessions ?? [];
        return { ...current, sessions: stored.filter(isUsable) };
      },
    },
  ),
);
