/** An authenticated session on ONE server. A user can hold many at the same time. */
export interface ServerSession {
  serverId: string;
  token: string;
  /** ISO-8601 UTC timestamp, or null when the server did not return one. */
  expiration: string | null;
  user: {
    name: string;
    email: string;
    role: string;
  };
}
