# GuardHub — Project Guide for Cursor AI

> Read this file fully before changing code. It is the single source of truth for what GuardHub is,
> how it is structured, how the backend behaves, and the rules to follow when extending it.

---

## 1. Project definition

**GuardHub** is a front-end-only (React + Vite + TypeScript) tool for RetailzPOS administrators.
It replaces the "Guard Key" box of the legacy ASP.NET MVC *Super Admin Portal* with a standalone app
that handles **many API servers at once**.

### What it does

1. **Login** with *email + password*. The credentials are sent to **every server** listed in `.env`
   (`VITE_SERVERS`) in parallel (`POST /api/Auth/Login`).
2. Login is **successful if at least one server returns `Status === 1` with a token** (and, optionally,
   an allowed role). Servers that reject the credentials are silently skipped.
3. The **dashboard** shows **one Guard Key card per successfully logged-in server**
   (5 successful servers → 5 cards), labelled with the server name.
4. Each card:
   - shows the live key (pushed through a **SignalR** hub),
   - **copies** the key,
   - **generates** a new key (SignalR `Generate` invoke).
   Cards have **no individual logout**.
5. Logout is global only: the header has a single **Logout all** button.
6. Sessions are persisted (localStorage) so a refresh keeps the user signed in; expired sessions are
   dropped automatically.

### Non-goals

No backend of its own, no user management, no password storage, no other RetailzPOS admin features.

### Reference implementation (legacy)

`D:\Projects\RETAILZPOS\Bit_Projects\supperadminportal\SUPPERADMINRETAILZPOS\Portal`

| Concern | Legacy file |
| --- | --- |
| Hub connection, `GuardKey` event, `Generate` invoke, REST fallback | `Scripts/Admin/Dashboard/index.js` |
| Guard key markup | `Views/AdminDashboard/Index.cshtml` |
| Login action / role handling | `Controllers/ApplicationController.cs` (`AccountLogin`) |
| REST fallback controller + model | `Controllers/Admin/AdminDashboardController.cs`, `Models/Admin/GuardKey.cs` |
| Endpoint paths | `Communication/Helper.cs` (`Auth.Login`, `Guard.Get/Generate`) |

GuardHub's behaviour must stay functionally identical to that script, **per server**.

---

## 2. Tech stack

| Area | Choice |
| --- | --- |
| Build | Vite 8, TypeScript (strict), path alias `@/` → `src/` |
| UI | React 19, plain CSS (`src/styles/global.css`), `lucide-react` icons |
| Routing | `react-router-dom` 7 (`BrowserRouter`) |
| State | `zustand` (+ `persist` middleware) for sessions only; local `useState` elsewhere |
| Realtime | `@microsoft/signalr` (JSON protocol, WebSockets) |
| HTTP | native `fetch` wrapped in `src/lib/http.ts` |

Do not add UI frameworks, form libraries, or data-fetching libraries unless truly required.

---

## 3. Backend contract (RetailzPOS API)

Each server has **two hosts** (`VITE_SERVERS` = `Name|ApiUrl|AdminApiUrl`):

- **API host** (`https://api1.retailzpos.com`, `RetailzposAPI`) — `Auth/Login` only. Its `Guard` controller has
  just `Compare`, so `Guard/Get`/`Generate`/`guardHub` do **not** exist there (404 = route not found).
- **Admin API host** (`https://adminapi1.retailzpos.com`, `SuperAdminAPI`) — `Guard/Get`, `Guard/Generate`
  and the `/guardHub` SignalR hub.

A bearer token from the API host is accepted by the admin host.
Every response is the envelope `{ "Status": number, "Message": string|null, "Data": T }`.

| Status | Meaning |
| --- | --- |
| `1` | Success |
| `0` | Error (e.g. `"Invalid Credentials!"`) |
| `2` / `4` | Admin API: token not accepted / unauthorized (returned with HTTP 200, not 401) |
| `3` | Legacy invalid token |
| `5` | `"Invalid Agent!"` — request `User-Agent` was not `PORTAL` |

### Endpoints

| Purpose | Request |
| --- | --- |
| Login | `POST /api/Auth/Login` body `{"Email","Password","Credential_id":0,"Remember":true}` |
| Get key (REST fallback, **admin host**) | `POST /api/Guard/Get` (JSON body `null`, `Authorization: Bearer <token>`) → `Data: "123456"` |
| Generate key (REST fallback, **admin host**) | `POST /api/Guard/Generate` (same) → `Data: "654321"` |
| SignalR hub (**admin host**) | `wss://<adminHost>/guardHub?User-Agent=PORTAL&access_token=<token>` |

Login `Data` (fields used): `Token`, `Expiration` (UTC, may lack a `Z`), `Role` (`ADMIN` / `SUPPORTAGENT` for
this app), `FirstName`, `LastName`, `Email`.

### SignalR specifics (the server depends on them)

```ts
new HubConnectionBuilder()
  .withUrl(`${baseUrl}/guardHub?User-Agent=PORTAL`, {
    accessTokenFactory: () => token,   // NO skipNegotiation, NO forced WebSockets
  })
  .withAutomaticReconnect()
```

- **Do NOT force WebSockets / `skipNegotiation`.** `POST /guardHub/negotiate` on the admin hosts offers only
  `ServerSentEvents` and `LongPolling` (no `WebSockets`), so a WebSockets-only connection always fails with
  "WebSocket failed to connect…". Let SignalR negotiate; it uses the best transport the server offers and the
  server still pushes `GuardKey` in real time (verified live on Portal 1). If WebSockets get enabled
  on the server later, SignalR picks them automatically.
- Server → client event **`GuardKey`** (arg: string) delivers the current/new key (also when another client
  generates a key for the same user).
- Client → server method **`Generate`** (no args). The new key arrives via the `GuardKey` event.
- If `connection.start()` fails (8 s timeout) → **API mode**: one `Guard/Get` read, generate via
  `Guard/Generate`. No polling is used; the card's **Retry** reconnects SignalR.

### The `User-Agent: PORTAL` requirement (critical)

The API returns `Status 5 "Invalid Agent!"` unless `User-Agent` is exactly `PORTAL`. **Browsers ignore a
`User-Agent` header set from JS** (verified in Chromium). Therefore all traffic goes through a
same-origin proxy that injects the header:

- `VITE_USE_PROXY=true` (default): REST calls go to `/proxy/<server-id>/...` (login) and
  `/proxy/<server-id>-admin/...` (Guard routes).
- The SignalR hub connects **directly** to the admin host (`getHubBaseUrl`): the server allows any origin
  with credentials (CORS `AllowAllPolicy`) and copies the `User-Agent` query parameter into the request
  header (`JwtBearerEvents.OnMessageReceived`), so no proxy is needed. If the hub cannot connect within 8 s
  the card falls back to REST ("API mode").
- Dev/preview: `vite.config.ts` builds one proxy rule per server (regex key `^/proxy/<id>/` — the trailing
  slash matters, otherwise `portal-1` would capture `portal-10…12`).
- Production (Cloudflare): `worker/index.ts` + `wrangler.jsonc` serve `dist/` and implement the same
  `/proxy/<id>[-admin]/api/...` routes (injects `User-Agent: PORTAL`, allow-list = `vars.SERVERS`, which MUST equal
  `VITE_SERVERS`; only `/api/` paths). Any other host: a reverse proxy, see `docs/nginx.conf.example`.
- The query-string `User-Agent=PORTAL` on the hub URL is kept because that is what the legacy portal does.

---

## 4. Environment variables

Defined in `.env` (git-ignored; copy from `.env.example`). All are bundled into the browser — **no secrets**.

| Variable | Description |
| --- | --- |
| `VITE_SERVERS` | `Name\|ApiUrl\|AdminApiUrl;...` — URLs have no `/api`. AdminApiUrl is optional (defaults to ApiUrl). Names must be unique; order = dashboard order. |
| `VITE_ALLOWED_ROLES` | Comma list. Roles accepted as a successful login. Empty = any. Default `ADMIN,SUPPORTAGENT`. |
| `VITE_REQUEST_TIMEOUT_MS` | REST timeout, default `20000`. |
| `VITE_USE_PROXY` | `true` (default) uses the `/proxy/<id>` path. |

The server **id** is the slug of its name (`Portal 10` → `portal-10`). It is used as the session key,
React key, and proxy path. Changing a server's name invalidates stored sessions for it (intended).

Only `src/config/env.ts` may read `import.meta.env`.

---

## 5. Architecture

Feature-based structure. Features own their API, state, hooks, components and pages. Cross-feature code
lives in `components/`, `lib/`, `config/`, `types/`.

```
GuardHub/
├─ AGENTS.md                      ← this file
├─ README.md                      ← human setup/usage guide
├─ .cursor/rules/guardhub.mdc     ← always-on short rules for Cursor
├─ .env / .env.example
├─ docs/nginx.conf.example        ← production proxy sample
├─ wrangler.jsonc                 ← Cloudflare Worker config (assets + SERVERS allow-list)
├─ worker/index.ts                ← Worker: /proxy/* reverse proxy, rest = static SPA
├─ worker/tsconfig.json           ← Workers types (checked by `npm run typecheck`)
├─ index.html, vite.config.ts, tsconfig.json, package.json
├─ public/favicon.svg
└─ src/
   ├─ main.tsx                    ← React entry (StrictMode)
   ├─ app/App.tsx                 ← Router + route table
   ├─ config/
   │  ├─ parseServers.ts          ← pure parser for VITE_SERVERS (also used by vite.config.ts)
   │  └─ env.ts                   ← typed env + getServerBaseUrl() + findServer()
   ├─ types/                      ← api.ts (envelope, login DTOs), server.ts, session.ts
   ├─ lib/
   │  ├─ http.ts                  ← postJson(), HttpError, isAuthError()
   │  ├─ clipboard.ts             ← copyToClipboard() with http fallback
   │  └─ date.ts                  ← parseApiDate(), isExpired()
   ├─ components/layout/AppHeader.tsx
   ├─ styles/global.css
   └─ features/
      ├─ auth/
      │  ├─ api/loginApi.ts            ← loginToServer(server, creds) → ServerSession
      │  ├─ api/loginToAllServers.ts   ← parallel login, returns {sessions, failures}
      │  ├─ store/sessionStore.ts      ← zustand+persist: sessions[], remove/clear/prune
      │  ├─ hooks/useLogin.ts          ← form logic: loading, progress, errors
      │  ├─ components/LoginForm.tsx
      │  ├─ components/RequireAuth.tsx ← route guard (≥1 session)
      │  └─ pages/LoginPage.tsx
      └─ guard-keys/
         ├─ api/guardHubConnection.ts  ← createGuardHubConnection(), event/method names
         ├─ api/guardApi.ts            ← REST fallback Get/Generate
         ├─ hooks/useGuardKey.ts       ← ONE server's live key (SignalR → REST fallback)
         ├─ components/GuardKeyCard.tsx
         └─ pages/DashboardPage.tsx    ← header + grid of cards
```

### Data flow

```
LoginForm ──submit──▶ useLogin ──▶ loginToAllServers ──▶ loginToServer × N (parallel, fetch via proxy)
                                         │ (≥1 success)
                                         ▼
                              sessionStore.setSessions()  (persisted)
                                         ▼
                 LoginPage sees sessions → <Navigate to="/">  → RequireAuth → DashboardPage
                                         ▼
          for each configured server that has a session:  <GuardKeyCard> → useGuardKey
                      SignalR connect ──ok──▶ "GuardKey" events update the key
                           └─fail──▶ REST fallback (API mode)
```

### Key design decisions

- **One `useGuardKey` instance per card** = one connection per server. Unmounting the card (logout all,
  expiry prune, navigation) stops the connection. Never share a connection between servers.
- **Dashboard order** follows `env.servers`, not the order of login responses.
- **Logout** = `clearSessions()` from the header's **Logout all**. There is no logout endpoint in the
  legacy flow; tokens are simply discarded. With no sessions left, `RequireAuth` redirects to `/login`.
  (`removeSession` still exists in the store, e.g. for future use, but no UI calls it.)
- **Session lifetime**: stored with `expiration`; filtered on rehydrate and every 60 s on the dashboard.
- **Security trade-off**: tokens live in `localStorage` (needed for refresh persistence). The password is
  never stored. If stricter handling is needed, switch the persist `storage` to `sessionStorage`.
- **StrictMode**: effects run twice in dev. `useGuardKey` uses a `disposed` flag so the first (cancelled)
  connection never writes state. Preserve this pattern.

---

## 6. UI behaviour (guard key card)

Matches the reference image: white rounded card, green circular key badge, grey "Guard Key" label,
grey read-only code pill (default `000000`), blue **copy** and **refresh (generate)** icons.
GuardHub adds the **server name** (bold, with a status dot) above the "Guard Key" label. The server name is
also repeated inside the connecting/error overlays so a covered card is still identifiable.

Card states (`GuardKeyStatus`): `connecting` and `reconnecting` show a blue overlay;
`disconnected`, `unauthorized`, `error` show a red overlay (with **Retry** unless unauthorized);
`connected` shows the key. Copy shows a green check for 1 s. Generate shows a spinner while pending;
failures appear as a transient red line under the code.

---

## 7. Coding conventions

- TypeScript `strict`; no `any`. Prefer `unknown` + narrowing. Use `import type` for types.
- Imports use the `@/` alias for anything outside the current feature folder; relative within a feature.
- Function components + hooks only. One exported component per file, PascalCase file name.
  Hooks `useX.ts`, API modules `xApi.ts`, stores `xStore.ts`.
- Network code stays in `api/` or `lib/http.ts`; components never call `fetch`/SignalR directly.
- Business logic in hooks, rendering in components. Keep components small.
- State: server/session data in zustand; ephemeral UI state in `useState`. Select narrow slices
  (`useSessionStore((s) => s.sessions)`), never the whole store.
- Errors shown to the user must be short, human-readable strings (see `HttpError`, `describeStatus`).
- CSS: add to `global.css` using the existing variables; BEM-ish flat class names; no inline styles
  except truly dynamic values. Icons from `lucide-react` only.
- Accessibility: every icon-only button needs `aria-label` (include the server name).
- Never log tokens or passwords. Never commit `.env`.

### Adding things

| Task | Where |
| --- | --- |
| New server | Add to `VITE_SERVERS` (and an nginx `location` in production). No code change. |
| New role allowed | `VITE_ALLOWED_ROLES`. |
| New hub event / method | `guardHubConnection.ts` constants + handler in `useGuardKey.ts`. |
| New page | `features/<feature>/pages/`, register in `app/App.tsx` (inside `RequireAuth` if protected). |
| New endpoint | `features/<feature>/api/`, use `postJson`, add types to `types/`. |

---

## 8. Commands

```bash
npm install
cp .env.example .env     # Windows: Copy-Item .env.example .env
npm run dev              # http://localhost:5173  (proxy enabled)
npm run typecheck        # tsc --noEmit
npm run build            # typecheck + production build -> dist/
npm run preview          # serve dist/ on :4173 with the same proxy (add --host for LAN)
npm run cf:dev           # build + run the Cloudflare Worker locally on :8787
npm run cf:deploy        # build + wrangler deploy (needs `npx wrangler login` once)
```

There is no test runner yet. When adding one use Vitest + Testing Library; priority targets are
`parseServers`, `loginToAllServers` (mock `loginToServer`), and `sessionStore` (expiry filtering).

---

## 9. Verified behaviour & known gotchas

- Verified against a mock API: partial login success (2 of 3 servers) shows 2 cards; SignalR key push;
  generate via hub; REST fallback when the hub is down; logout all; reload keeps
  session; real servers answer `Status 0 "Invalid Credentials!"` through the proxy for all 12 hosts.
- **404 on Guard routes / hub = wrong host** (they live only on the admin host; the API host has no such
  route). A rejected token on the admin host is HTTP 200 with `Status 2` or `4`, mapped to an
  "unauthorized" state in `guardApi.ts`. The `?User-Agent=PORTAL` query string is NOT a cause of failures.
- Verified with a real `SUPPORTAGENT` login on Portal 1: the card connects over SignalR (negotiated
  transport, card shows "Live" without "API mode") and loads the key from the hub. Root cause of the earlier
  "WebSocket failed to connect": `/guardHub/negotiate` advertises only ServerSentEvents/LongPolling, so
  forcing WebSockets (`skipNegotiation`) can never work on these hosts. Diagnose similar problems by
  POSTing `/guardHub/negotiate` and reading `availableTransports`.
- Vite proxy keys are **prefix** matches by default; always use the anchored regex form already in
  `vite.config.ts`.
- `localhost` is a secure context (clipboard API works); on plain-http hosts `copyToClipboard` falls
  back to `execCommand`.
- TypeScript 7 removed `baseUrl`; `paths` must be relative (`./src/*`).
