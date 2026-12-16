/** Envelope returned by every RetailzPOS endpoint. `Status === 1` means success. */
export interface ApiResult<T> {
  Status: number;
  Message: string | null;
  Data: T;
}

export const API_STATUS = {
  Error: 0,
  Success: 1,
  /** Admin API (`SuperAdminAPI`): "Invalid Token!". */
  InvalidToken: 2,
  /** Legacy portal template value for an invalid token. */
  LegacyInvalidToken: 3,
  /** Admin API: "Unauthorized User!". */
  Unauthorized: 4,
  /** "Invalid Agent!" (User-Agent is not PORTAL). */
  InvalidAgent: 5,
} as const;

/** Statuses meaning "this token is not accepted". */
export const AUTH_FAILURE_STATUSES: readonly number[] = [
  API_STATUS.InvalidToken,
  API_STATUS.LegacyInvalidToken,
  API_STATUS.Unauthorized,
];

/** Subset of `Communication.Response.Login` that GuardHub uses. */
export interface LoginResponseData {
  id: number;
  UserId: number;
  FirstName: string | null;
  LastName: string | null;
  Email: string | null;
  Role: string | null;
  Token: string | null;
  RefreshToken: string | null;
  Expiration: string | null;
}

export interface LoginRequest {
  Email: string;
  Password: string;
  Credential_id: number;
  Remember: boolean;
}
