import type { ServerConfig } from '../types/server';
import { parseServers } from './parseServers';

const toList = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);

const timeout = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS);

/** Single source of truth for runtime configuration. Never read `import.meta.env` elsewhere. */
export const env = {
  servers: parseServers(import.meta.env.VITE_SERVERS),
  allowedRoles: toList(import.meta.env.VITE_ALLOWED_ROLES),
  requestTimeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : 20_000,
  useProxy: import.meta.env.VITE_USE_PROXY === 'true',
} as const;

/** Proxy path prefix for the server's main API / admin API. */
export const proxyPath = (server: ServerConfig) => `/proxy/${server.id}`;
export const adminProxyPath = (server: ServerConfig) => `/proxy/${server.id}-admin`;

/** Main API base URL (login). Direct, or via the same-origin proxy. */
export function getServerBaseUrl(server: ServerConfig): string {
  return env.useProxy ? proxyPath(server) : server.url;
}

/**
 * SignalR hub base URL. ALWAYS direct to the admin host, exactly like the legacy portal:
 * The server allows any origin with credentials, and copies the `User-Agent` query parameter into
 * the request header (`JwtBearerEvents.OnMessageReceived`), so no proxy is needed.
 */
export function getHubBaseUrl(server: ServerConfig): string {
  return server.adminUrl;
}

/** Admin API base URL (Guard Key REST + `/guardHub`). Direct, or via the same-origin proxy. */
export function getAdminBaseUrl(server: ServerConfig): string {
  if (server.adminUrl === server.url) return getServerBaseUrl(server);
  return env.useProxy ? adminProxyPath(server) : server.adminUrl;
}

export function findServer(serverId: string): ServerConfig | undefined {
  return env.servers.find((server) => server.id === serverId);
}
