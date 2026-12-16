/** A RetailzPOS portal configured through `VITE_SERVERS`. */
export interface ServerConfig {
  /** Stable slug derived from the name (e.g. `portal-1`). Used as key + proxy path. */
  id: string;
  /** Display name (e.g. `Portal 1`). */
  name: string;
  /** Main API base URL (login), no trailing slash, no `/api` suffix. */
  url: string;
  /**
   * Admin API base URL (Guard Key REST + `/guardHub` SignalR). In production these routes live on a
   * separate `adminapiN` host. Falls back to `url` when not configured.
   */
  adminUrl: string;
}
