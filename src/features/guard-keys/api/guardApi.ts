import { HttpError, postJson } from '@/lib/http';
import { API_STATUS, AUTH_FAILURE_STATUSES } from '@/types/api';

/**
 * REST fallback used when the SignalR hub cannot be reached
 * (mirrors `AdminDashboard/GetGuardKey` + `GenerateGuardKey` in the reference portal).
 *
 * `baseUrl` MUST be the ADMIN API base (`adminapiN` host); the main API has no `Guard/Get`.
 */
async function callGuardEndpoint(baseUrl: string, action: 'Get' | 'Generate', token: string) {
  const result = await postJson<string>(`${baseUrl}/api/Guard/${action}`, null, { token });

  // The admin API answers HTTP 200 with Status 2/3/4 when it does not accept the token.
  if (AUTH_FAILURE_STATUSES.includes(result.Status)) {
    throw new HttpError(result.Message || 'Token rejected by the server', 401);
  }
  if (result.Status !== API_STATUS.Success) {
    throw new HttpError(result.Message || 'Could not load the guard key');
  }
  return String(result.Data ?? '');
}

export const getGuardKey = (baseUrl: string, token: string) => callGuardEndpoint(baseUrl, 'Get', token);

export const generateGuardKey = (baseUrl: string, token: string) =>
  callGuardEndpoint(baseUrl, 'Generate', token);
