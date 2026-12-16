import { useCallback, useState } from 'react';
import { env } from '@/config/env';
import type { Credentials } from '../api/loginApi';
import { loginToAllServers, type LoginFailure } from '../api/loginToAllServers';
import { useSessionStore } from '../store/sessionStore';

interface LoginState {
  isLoading: boolean;
  progress: { done: number; total: number };
  failures: LoginFailure[];
  error: string | null;
}

const initialState: LoginState = {
  isLoading: false,
  progress: { done: 0, total: 0 },
  failures: [],
  error: null,
};

/** Drives the login form: signs in to all servers and stores every successful session. */
export function useLogin() {
  const setSessions = useSessionStore((state) => state.setSessions);
  const [state, setState] = useState<LoginState>(initialState);

  const login = useCallback(
    async (credentials: Credentials): Promise<boolean> => {
      if (env.servers.length === 0) {
        setState({ ...initialState, error: 'No servers configured. Set VITE_SERVERS in your .env file.' });
        return false;
      }

      setState({ ...initialState, isLoading: true, progress: { done: 0, total: env.servers.length } });

      const { sessions, failures } = await loginToAllServers(credentials, (done, total) =>
        setState((prev) => ({ ...prev, progress: { done, total } })),
      );

      if (sessions.length === 0) {
        setState({
          ...initialState,
          failures,
          error: 'Login failed on every server. Check your email and password.',
        });
        return false;
      }

      setSessions(sessions);
      setState(initialState);
      return true;
    },
    [setSessions],
  );

  return { ...state, login };
}
