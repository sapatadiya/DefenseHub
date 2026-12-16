# GuardHub

Multi-server **Guard Key** dashboard for RetailzPOS. Sign in once; GuardHub logs in to every configured
API server and shows one live Guard Key card per server that accepted your credentials.

- **Login**: email + password, sent to all servers in `.env` in parallel. Access is granted if **any**
  server answers with success.
- **Dashboard**: one card per successful server (server name, live key, copy, generate).
- **Live keys**: SignalR (`/guardHub`), with automatic REST fallback when the hub is unreachable.
- **Logout**: a single **Logout all** button in the header.

Developer / AI guide: see [`AGENTS.md`](./AGENTS.md).

## Quick start

Requirements: Node.js 20+.

```bash
npm install
copy .env.example .env      # PowerShell: Copy-Item .env.example .env
npm run dev                 # http://localhost:5173
```

## Configuration (`.env`)

```env
VITE_SERVERS=Portal 1|https://api1.retailzpos.com|https://adminapi1.retailzpos.com;Portal 2|https://api2.retailzpos.com|https://adminapi2.retailzpos.com;...
VITE_ALLOWED_ROLES=ADMIN,SUPPORTAGENT
VITE_REQUEST_TIMEOUT_MS=20000
VITE_USE_PROXY=true
```

| Variable | Notes |
| --- | --- |
| `VITE_SERVERS` | `Name\|ApiUrl\|AdminApiUrl` entries separated by `;`. URLs **without** `/api`. Login uses ApiUrl; Guard Key REST + SignalR use AdminApiUrl. |
| `VITE_ALLOWED_ROLES` | Roles treated as a successful login. Empty = any. |
| `VITE_REQUEST_TIMEOUT_MS` | REST timeout. |
| `VITE_USE_PROXY` | Keep `true`. The API requires `User-Agent: PORTAL`, which browsers cannot send, so requests go through `/proxy/<server-id>` where the header is added. |

Configured servers (from `.env.example`): Portal 1–12 → `api1`, `api2`, `api3`, `ohioapi`, `api5`–`api9`,
`apix`, `apixi`, `api12` on `retailzpos.com`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with built-in proxy |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve `dist/` with the same proxy (`-- --host` for LAN access) |
| `npm run cf:dev` | Build, then run the Cloudflare Worker locally (`http://localhost:8787`) |
| `npm run cf:dry-run` | Build and bundle the Worker without deploying |
| `npm run cf:deploy` | Build and deploy to Cloudflare |

## Deployment

`dist/` is static, but the app needs the `/proxy/<server-id>[-admin]/` routes to forward to each API and set
`User-Agent: PORTAL`. The SignalR hub is contacted directly by the browser (no proxy needed).
Proxy ids are derived from server names (`Portal 10` → `portal-10`).

### Cloudflare Worker (recommended)

`wrangler.jsonc` + `worker/index.ts` deploy the SPA **and** the proxy as one Worker (static assets +
`/proxy/*` handler that injects `User-Agent: PORTAL`; only configured hosts and `/api/...` paths are reachable).

1. `npm install`, make sure `.env` has the right `VITE_SERVERS` (it is baked into the build).
2. Keep `vars.SERVERS` in `wrangler.jsonc` **identical** to `VITE_SERVERS` (the Worker's proxy allow-list).
3. `npx wrangler login` (once), then `npm run cf:deploy`. The app is live at
   `https://guardhub.<your-subdomain>.workers.dev`.
4. Custom domain: Cloudflare dashboard → Workers & Pages → guardhub → Settings → Domains & Routes, or add
   `"routes": [{ "pattern": "guardhub.example.com", "custom_domain": true }]` to `wrangler.jsonc`.
5. Git-based deploys: connect the repo under Workers & Pages (build command `npm run build`,
   deploy command `npx wrangler deploy`); set `VITE_SERVERS` as a build variable there, since `.env` is git-ignored.

Test locally first with `npm run cf:dev`. Adding a server means editing both `VITE_SERVERS` and `vars.SERVERS`.

### Other hosts

Use `npm run preview -- --host` for a simple internal host, or adapt
[`docs/nginx.conf.example`](./docs/nginx.conf.example).

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `Invalid Agent!` on login | `VITE_USE_PROXY` is not `true`, or the production proxy is not setting `User-Agent: PORTAL`. |
| Login fails on every server | Wrong credentials, role not in `VITE_ALLOWED_ROLES`, or servers unreachable. Expand **Details per server**. |
| Card shows "Server rejected this session" | The admin API did not accept the token (expired/invalid). Use **Logout all** and sign in again. A 404 instead means the admin URL in `VITE_SERVERS` is wrong. |
| Card stuck on "Connecting…" | The SignalR connection is slow/blocked; the card falls back to REST ("API mode") after 8 s. Use **Retry** to reconnect. |
| Changed `.env` but nothing changed | Restart `npm run dev` (Vite reads env at startup). |

## Security notes

- Everything in `.env` is public in the browser bundle — never put secrets there.
- Tokens are stored in `localStorage` so a refresh keeps you signed in; the password is never stored.
  Use **Logout all** on shared machines.
