import { HubConnection, HubConnectionBuilder, LogLevel } from '@microsoft/signalr';

/** Server -> client event that carries the current guard key (payload: string). */
export const GUARD_KEY_EVENT = 'GuardKey';
/** Client -> server hub method that generates a new key; the result arrives via `GuardKey`. */
export const GENERATE_METHOD = 'Generate';

/**
 * Builds the SignalR connection for one server.
 *
 * The connection NEGOTIATES its transport instead of forcing WebSockets: the admin API hosts do not
 * advertise WebSockets (`/guardHub/negotiate` offers only ServerSentEvents + LongPolling), so a
 * WebSockets-only / skipNegotiation connection can never be established. SignalR picks the best
 * transport the server offers (WebSockets when available, otherwise Server-Sent Events), and the
 * server still pushes `GuardKey` in real time.
 *
 * The JWT is supplied through `accessTokenFactory` (Authorization header for HTTP transports,
 * `access_token` query string for WebSockets) and `User-Agent=PORTAL` is passed as a query parameter
 * because browsers cannot set that header; the server copies it into the request header.
 */
export function createGuardHubConnection(baseUrl: string, token: string): HubConnection {
  return new HubConnectionBuilder()
    .withUrl(`${baseUrl}/guardHub?User-Agent=PORTAL`, {
      accessTokenFactory: () => token,
    })
    .withAutomaticReconnect()
    .configureLogging(LogLevel.None)
    .build();
}
