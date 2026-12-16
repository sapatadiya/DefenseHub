import { env } from '@/config/env';
import type { ApiResult } from '@/types/api';

export class HttpError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

interface PostJsonOptions {
  /** Bearer token. Omit for anonymous calls (login). */
  token?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

/**
 * POST a JSON body to a RetailzPOS endpoint and return the parsed `{Status, Message, Data}`
 * envelope. Every request carries `User-Agent: PORTAL`, exactly like the reference portal.
 *
 * Throws `HttpError` for network failures, timeouts and non-2xx responses. A 2xx response with
 * `Status !== 1` is returned as-is; callers decide how to treat it.
 */
export async function postJson<T>(
  url: string,
  body: unknown = null,
  { token, timeoutMs = env.requestTimeoutMs, signal }: PostJsonOptions = {},
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), timeoutMs);
  const onExternalAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', onExternalAbort);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'PORTAL',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = await readJson<ApiResult<T>>(response);

    if (!response.ok) {
      throw new HttpError(payload?.Message || describeStatus(response.status), response.status);
    }
    if (!payload) {
      throw new HttpError('Server returned an empty or invalid response', response.status);
    }
    return payload;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (controller.signal.aborted) {
      throw new HttpError(
        controller.signal.reason === 'timeout' ? 'Request timed out' : 'Request cancelled',
      );
    }
    // fetch() only rejects with TypeError for network level problems (DNS, offline, CORS).
    throw new HttpError('Server not reachable (network or CORS error)');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

/** True when the error means "token missing / rejected". */
export const isAuthError = (error: unknown): boolean =>
  error instanceof HttpError && (error.status === 401 || error.status === 403);

function describeStatus(status: number): string {
  if (status === 401 || status === 403) return `Access denied (${status})`;
  if (status === 404) return 'Endpoint not found on this server (404). Check the server URLs in .env';
  return `Request failed (${status})`;
}

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
