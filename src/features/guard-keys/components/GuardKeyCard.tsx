import { Check, Copy, KeyRound, Loader2, RefreshCw, RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { copyToClipboard } from '@/lib/clipboard';
import type { ServerConfig } from '@/types/server';
import type { ServerSession } from '@/types/session';
import { EMPTY_KEY, useGuardKey, type GuardKeyStatus } from '../hooks/useGuardKey';

interface GuardKeyCardProps {
  server: ServerConfig;
  session: ServerSession;
}

const STATUS_LABEL: Record<GuardKeyStatus, string> = {
  connecting: 'Connecting…',
  connected: 'Live',
  reconnecting: 'Reconnecting…',
  disconnected: 'Disconnected',
  unauthorized: 'Session expired',
  error: 'Unavailable',
};

/** One Guard Key box for one server: server name, live key, copy and generate. */
export function GuardKeyCard({ server, session }: GuardKeyCardProps) {
  const { guardKey, status, mode, message, hubError, isGenerating, actionError, generate, retry } =
    useGuardKey(server, session);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1000);
    return () => clearTimeout(timer);
  }, [copied]);

  const isReady = status === 'connected' && guardKey !== '';
  const overlayKind = status === 'connecting' || status === 'reconnecting' ? 'info' : status === 'connected' ? null : 'error';

  const handleCopy = async () => {
    if (!guardKey) return;
    setCopied(await copyToClipboard(guardKey));
  };

  return (
    <article className="card key-card" data-status={status}>
      <span className="key-badge">
        <KeyRound size={26} />
      </span>

      <div className="key-body">
        <div className="key-title">
          <div className="key-title-row">
            <span className={`status-dot status-${status}`} />
            <h2 className="server-name" title={server.url}>
              {server.name}
            </h2>
          </div>
          <span className="key-label">Guard Key</span>
        </div>

        <div className="key-row">
          <input
            className="key-input"
            type="text"
            readOnly
            value={guardKey || EMPTY_KEY}
            aria-label={`Guard key for ${server.name}`}
          />
          <button
            type="button"
            className="icon-button icon-copy"
            onClick={handleCopy}
            disabled={!isReady}
            aria-label={`Copy guard key for ${server.name}`}
            title="Copy"
          >
            {copied ? <Check size={20} className="icon-success" /> : <Copy size={20} />}
          </button>
          <button
            type="button"
            className="icon-button icon-generate"
            onClick={() => void generate()}
            disabled={status !== 'connected' || isGenerating}
            aria-label={`Generate new guard key for ${server.name}`}
            title="Generate new key"
          >
            <RefreshCw size={20} className={isGenerating ? 'spin' : undefined} />
          </button>
        </div>

        <p className="key-meta" title={mode === 'api' && hubError ? `Live connection failed: ${hubError}` : undefined}>
          {actionError ? (
            <span className="text-error">{actionError}</span>
          ) : (
            <>
              {STATUS_LABEL[status]}
              {status === 'connected' && mode === 'api' && ' · API mode'}
            </>
          )}
        </p>
      </div>

      {overlayKind && (
        <div className="key-overlay" data-type={overlayKind} role="status">
          <strong className="key-overlay-server">{server.name}</strong>
          {overlayKind === 'info' && <Loader2 size={20} className="spin" />}
          <p>{message ?? STATUS_LABEL[status]}</p>
          {overlayKind === 'error' && status !== 'unauthorized' && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={retry}>
              <RotateCw size={14} /> Retry
            </button>
          )}
        </div>
      )}
    </article>
  );
}
