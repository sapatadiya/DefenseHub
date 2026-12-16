import { KeyRound, LogOut } from 'lucide-react';

interface AppHeaderProps {
  connectedCount: number;
  totalServers: number;
  userName?: string;
  onLogoutAll: () => void;
}

export function AppHeader({ connectedCount, totalServers, userName, onLogoutAll }: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <div className="app-title">
          <span className="key-badge key-badge-sm">
            <KeyRound size={18} />
          </span>
          <div>
            <h1>GuardHub</h1>
            <p>
              {connectedCount} of {totalServers} servers signed in
              {userName ? ` · ${userName}` : ''}
            </p>
          </div>
        </div>

        <button type="button" className="btn btn-danger-outline" onClick={onLogoutAll}>
          <LogOut size={16} />
          Logout all
        </button>
      </div>
    </header>
  );
}
