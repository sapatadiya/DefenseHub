import { parseServers } from '../src/config/parseServers.ts';

interface Env {
  /** Static assets of the built SPA (`dist/`). */
  ASSETS: Fetcher;
  /** Same format as `VITE_SERVERS`: `Name|ApiUrl|AdminApiUrl;...` */
  SERVERS: string;
}

const PROXY_PREFIX = '/proxy/';
/** Request headers that are forwarded to the RetailzPOS API. Everything else (cookies, Origin, ...) is dropped. */
const FORWARDED_HEADERS = ['authorization', 'content-type', 'accept', 'accept-language'];

type TargetMap = Map<string, string>;

let cachedRaw: string | undefined;
let cachedTargets: TargetMap = new Map();

/** `<id>` -> API host, `<id>-admin` -> admin API host (mirrors `vite.config.ts`). */
function getTargets(raw: string): TargetMap {
  if (raw !== cachedRaw) {
    const targets: TargetMap = new Map();
    for (const server of parseServers(raw)) {
      targets.set(server.id, server.url);
      if (server.adminUrl !== server.url) targets.set(`${server.id}-admin`, server.adminUrl);
    }
    cachedRaw = raw;
    cachedTargets = targets;
  }
  return cachedTargets;
}

function json(status: number, message: string): Response {
  return new Response(JSON.stringify({ Status: 0, Message: message, Data: null }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/**
 * Same-origin reverse proxy: `/proxy/<server-id>[-admin]/api/...` -> real API host.
 * Browsers cannot set `User-Agent`, but the API requires `User-Agent: PORTAL`, so it is injected here.
 * Only the hosts configured in `SERVERS` and only `/api/...` paths are reachable (not an open proxy).
 */
async function handleProxy(request: Request, env: Env, url: URL): Promise<Response> {
  const rest = url.pathname.slice(PROXY_PREFIX.length);
  const slash = rest.indexOf('/');
  const targetKey = slash === -1 ? rest : rest.slice(0, slash);
  const path = slash === -1 ? '/' : rest.slice(slash);

  const base = getTargets(env.SERVERS).get(targetKey);
  if (!base) return json(404, 'Unknown server');
  if (!path.startsWith('/api/')) return json(404, 'Not found');

  const headers = new Headers();
  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set('User-Agent', 'PORTAL');

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const upstream = await fetch(`${base}${path}${url.search}`, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
  });

  const response = new Response(upstream.body, upstream);
  response.headers.set('cache-control', 'no-store');
  return response;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith(PROXY_PREFIX)) {
      try {
        return await handleProxy(request, env, url);
      } catch {
        return json(502, 'Server not reachable');
      }
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
