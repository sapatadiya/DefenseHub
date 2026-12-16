import { env, getServerBaseUrl } from '@/config/env';
import { postJson } from '@/lib/http';
import { API_STATUS, type LoginRequest, type LoginResponseData } from '@/types/api';
import type { ServerConfig } from '@/types/server';
import type { ServerSession } from '@/types/session';

export interface Credentials {
  email: string;
  password: string;
}

/**
 * `POST {server}/api/Auth/Login`
 * Resolves with a session when the server answers `Status === 1` with a token.
 * Rejects with an `Error` whose message is safe to show to the user.
 */
export async function loginToServer(
  server: ServerConfig,
  { email, password }: Credentials,
  signal?: AbortSignal,
): Promise<ServerSession> {
  const request: LoginRequest = {
    Email: email,
    Password: password,
    Credential_id: 0,
    Remember: true,
  };

  const result = await postJson<LoginResponseData | null>(
    `${getServerBaseUrl(server)}/api/Auth/Login`,
    request,
    { signal },
  );

  const data = result.Data;
  if (result.Status !== API_STATUS.Success || !data?.Token) {
    // The API rejects any request whose User-Agent is not exactly "PORTAL" (Status 5).
    // Browsers cannot set that header, so this means the same-origin proxy is not in use.
    if (/invalid agent/i.test(result.Message ?? '') && !env.useProxy) {
      throw new Error('Invalid Agent! Set VITE_USE_PROXY=true so requests are sent with User-Agent: PORTAL');
    }
    throw new Error(result.Message || 'Invalid email or password');
  }

  const role = (data.Role ?? '').toUpperCase();
  if (env.allowedRoles.length > 0 && !env.allowedRoles.includes(role)) {
    throw new Error(`Role "${data.Role ?? 'unknown'}" is not allowed`);
  }

  return {
    serverId: server.id,
    token: data.Token,
    expiration: data.Expiration,
    user: {
      name: [data.FirstName, data.LastName].filter(Boolean).join(' ') || email,
      email: data.Email || email,
      role,
    },
  };
}
