import { HubConnectionState, type HubConnection } from '@microsoft/signalr';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getAdminBaseUrl, getHubBaseUrl } from '@/config/env';
import { isAuthError } from '@/lib/http';
import type { ServerConfig } from '@/types/server';
import type { ServerSession } from '@/types/session';
import { generateGuardKey, getGuardKey } from '../api/guardApi';
import { createGuardHubConnection, GENERATE_METHOD, GUARD_KEY_EVENT } from '../api/guardHubConnection';

export type GuardKeyStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'unauthorized'
  | 'error';

/** `signalr` = live hub connection. `api` = REST fallback (hub unreachable). */
export type GuardKeyMode = 'signalr' | 'api';

export const EMPTY_KEY = '000000';

const SESSION_REJECTED_MESSAGE =
  'The server did not accept this session (token expired or invalid). Use "Logout all" and sign in again.';

/** If the hub is connected but pushes nothing, ask the REST endpoint once after this delay. */
const INITIAL_KEY_WAIT_MS = 3000;
const ACTION_ERROR_MS = 4000;
/** Give the SignalR connection this long to start before falling back to REST. */
const HUB_START_TIMEOUT_MS = 8000;
/**
 * Owns the live guard key of ONE server.
 * One hook instance == one SignalR connection (or REST fallback). Render one per session.
 */
export function useGuardKey(server: ServerConfig, session: ServerSession) {
  const { token } = session;
  // Guard Key REST + SignalR hub are served by the ADMIN API host, not the login host.
  const baseUrl = getAdminBaseUrl(server); // REST (same-origin proxy when enabled)
  const hubBaseUrl = getHubBaseUrl(server); // SignalR (always direct, see env.ts)

  const [guardKey, setGuardKey] = useState('');
  const [status, setStatus] = useState<GuardKeyStatus>('connecting');
  const [mode, setMode] = useState<GuardKeyMode>('signalr');
  const [message, setMessage] = useState<string | null>(null);
  /** Why the live (SignalR) connection failed, when running in REST fallback mode. */
  const [hubError, setHubError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const connectionRef = useRef<HubConnection | null>(null);
  const modeRef = useRef<GuardKeyMode>('signalr');
  const keyRef = useRef('');
  const applyKey = useCallback((value: string) => {
    keyRef.current = value;
    setGuardKey(value);
  }, []);

  useEffect(() => {
    let disposed = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    keyRef.current = '';
    setGuardKey('');
    setMessage(null);
    setHubError(null);
    setStatus('connecting');

    const failWith = (error: unknown, fallback: string, hubError?: string) => {
      if (disposed) return;
      if (isAuthError(error)) {
        setStatus('unauthorized');
        setMessage(SESSION_REJECTED_MESSAGE);
        return;
      }
      const reason = error instanceof Error && error.message ? error.message : fallback;
      setStatus('error');
      setMessage(hubError ? `${reason} (live connection: ${hubError})` : reason);
    };

    /** Hub unreachable -> read the key through REST and keep generating via REST. */
    const startApiMode = async (hubError?: string) => {
      modeRef.current = 'api';
      setMode('api');
      setHubError(hubError ?? null);
      try {
        const key = await getGuardKey(baseUrl, token);
        if (disposed) return;
        applyKey(key);
        setStatus('connected');
      } catch (error) {
        failWith(error, 'Server not found', hubError);
      }
    };

    modeRef.current = 'signalr';
    setMode('signalr');

    const connection = createGuardHubConnection(hubBaseUrl, token);
    connectionRef.current = connection;

    // Don't wait forever on an unreachable hub; give up early and use REST.
    let isStarted = false;
    let hubTimedOut = false;
    timers.push(
      setTimeout(() => {
        if (isStarted || disposed) return;
        hubTimedOut = true;
        void connection.stop().catch(() => undefined); // makes start() reject below
      }, HUB_START_TIMEOUT_MS),
    );

    connection.on(GUARD_KEY_EVENT, (data: unknown) => {
      if (disposed) return;
      applyKey(String(data ?? ''));
      setIsGenerating(false);
    });

    connection.onreconnecting(() => {
      if (disposed) return;
      setStatus('reconnecting');
      setMessage('Reconnecting to server…');
    });

    connection.onreconnected(() => {
      if (disposed) return;
      setStatus('connected');
      setMessage(null);
    });

    connection.onclose((error) => {
      if (disposed) return;
      setStatus('disconnected');
      setMessage(error ? error.message : 'Server disconnected');
    });

    connection
      .start()
      .then(() => {
        isStarted = true;
        if (disposed) return;
        setStatus('connected');
        setMessage(null);

        // Safety net: some servers only push the key after an action, so read it once via REST.
        timers.push(
          setTimeout(() => {
            if (disposed || keyRef.current) return;
            getGuardKey(baseUrl, token)
              .then((key) => !disposed && !keyRef.current && applyKey(key))
              .catch(() => undefined);
          }, INITIAL_KEY_WAIT_MS),
        );
      })
      .catch((error: unknown) => {
        if (disposed) return;
        // Keep the SignalR failure reason (shown if the REST fallback fails too).
        const hubError = hubTimedOut
          ? 'timed out'
          : error instanceof Error
            ? error.message.split('\n')[0].slice(0, 160)
            : undefined;
        void startApiMode(hubError);
      });

    return () => {
      disposed = true;
      timers.forEach(clearTimeout);
      connectionRef.current = null;
      void connection.stop().catch(() => undefined);
    };
  }, [baseUrl, hubBaseUrl, token, attempt, applyKey]);

  // Auto-clear transient action errors (failed generate).
  useEffect(() => {
    if (!actionError) return;
    const timer = setTimeout(() => setActionError(null), ACTION_ERROR_MS);
    return () => clearTimeout(timer);
  }, [actionError]);

  const generate = useCallback(async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setActionError(null);

    try {
      if (modeRef.current === 'api') {
        applyKey(await generateGuardKey(baseUrl, token));
      } else {
        const connection = connectionRef.current;
        if (!connection || connection.state !== HubConnectionState.Connected) {
          throw new Error('Not connected to the server');
        }
        // The new key is delivered through the `GuardKey` event handler above.
        await connection.invoke(GENERATE_METHOD);
      }
    } catch (error) {
      if (isAuthError(error)) {
        setStatus('unauthorized');
        setMessage(SESSION_REJECTED_MESSAGE);
      } else {
        setActionError(error instanceof Error ? error.message : 'Could not generate a new key');
      }
    } finally {
      setIsGenerating(false);
    }
  }, [applyKey, baseUrl, isGenerating, token]);

  /** Re-create the connection (used by the "Retry" button on error overlays). */
  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  return { guardKey, status, mode, message, hubError, isGenerating, actionError, generate, retry };
}
