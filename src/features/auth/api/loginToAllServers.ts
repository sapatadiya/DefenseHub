import { env } from '@/config/env';
import type { ServerConfig } from '@/types/server';
import type { ServerSession } from '@/types/session';
import { loginToServer, type Credentials } from './loginApi';

export interface LoginFailure {
  server: ServerConfig;
  message: string;
}

export interface MultiLoginResult {
  sessions: ServerSession[];
  failures: LoginFailure[];
}

/**
 * Try to sign in to every configured server in parallel.
 * The caller treats the login as successful when `sessions.length > 0`.
 * A failing server never blocks or fails the others.
 */
export async function loginToAllServers(
  credentials: Credentials,
  onProgress?: (done: number, total: number) => void,
): Promise<MultiLoginResult> {
  const servers = env.servers;
  let done = 0;

  type Outcome = { ok: true; session: ServerSession } | { ok: false; failure: LoginFailure };

  const outcomes = await Promise.all(
    servers.map(async (server): Promise<Outcome> => {
      try {
        return { ok: true, session: await loginToServer(server, credentials) };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Login failed';
        return { ok: false, failure: { server, message } };
      } finally {
        onProgress?.(++done, servers.length);
      }
    }),
  );

  const sessions: ServerSession[] = [];
  const failures: LoginFailure[] = [];
  for (const outcome of outcomes) {
    if (outcome.ok) sessions.push(outcome.session);
    else failures.push(outcome.failure);
  }
  return { sessions, failures };
}
