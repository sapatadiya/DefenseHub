import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import { parseServers } from './src/config/parseServers.ts';

/**
 * Optional same-origin proxy (VITE_USE_PROXY=true).
 *
 * Each server in VITE_SERVERS is exposed at two paths, both forwarded with the
 * `User-Agent: PORTAL` header the RetailzPOS API requires (browsers cannot set it):
 *   /proxy/<id>/*        -> main API   (login)
 *   /proxy/<id>-admin/*  -> admin API  (Guard Key REST + /guardHub), only when it is a different host
 */
function buildProxy(rawServers: string): Record<string, ProxyOptions> {
  const proxy: Record<string, ProxyOptions> = {};

  const add = (prefix: string, target: string) => {
    // Regex key (starts with ^) with a trailing slash: a plain `/proxy/portal-1` key would also
    // capture `/proxy/portal-10`, `/proxy/portal-11`, ...
    proxy[`^${prefix}/`] = {
      target,
      changeOrigin: true,
      secure: true,
      ws: true,
      rewrite: (path) => path.slice(prefix.length) || '/',
      headers: { 'User-Agent': 'PORTAL' },
    };
  };

  for (const server of parseServers(rawServers)) {
    add(`/proxy/${server.id}`, server.url);
    if (server.adminUrl !== server.url) add(`/proxy/${server.id}-admin`, server.adminUrl);
  }
  return proxy;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const useProxy = env.VITE_USE_PROXY === 'true';
  const proxy = useProxy ? buildProxy(env.VITE_SERVERS ?? '') : undefined;

  return {
    plugins: [react()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
  };
});
