import type { ServerConfig } from '../types/server';

const HTTP_URL = /^https?:\/\//i;

/**
 * Pure parser for the `VITE_SERVERS` value:
 *   `Name|ApiUrl|AdminApiUrl;Name|ApiUrl|AdminApiUrl;...`
 * `AdminApiUrl` is optional (defaults to `ApiUrl`).
 * Kept dependency-free so it can be shared by the app and `vite.config.ts`.
 */
export function parseServers(raw: string | undefined): ServerConfig[] {
  if (!raw) return [];

  const servers: ServerConfig[] = [];
  const usedIds = new Set<string>();

  for (const entry of raw.split(';')) {
    const [rawName, rawUrl, rawAdminUrl] = entry.split('|').map((part) => part.trim());
    const name = rawName ?? '';
    const url = normaliseUrl(rawUrl);
    const adminUrl = normaliseUrl(rawAdminUrl) || url;
    if (!name || !HTTP_URL.test(url) || !HTTP_URL.test(adminUrl)) continue;

    let id = slugify(name) || `server-${servers.length + 1}`;
    while (usedIds.has(id)) id = `${id}-${servers.length + 1}`;
    usedIds.add(id);

    servers.push({ id, name, url, adminUrl });
  }

  return servers;
}

function normaliseUrl(value: string | undefined): string {
  return (value ?? '').replace(/\/+$/, '');
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
