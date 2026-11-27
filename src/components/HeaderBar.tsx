import {
  Cloud,
  CloudOff,
  Download,
  Moon,
  Repeat,
  Settings,
  Sun,
  Type,
  User,
} from 'lucide-react';
import { FONT_OPTIONS, type FontMode, type SyncStatus, type ThemeMode } from '../types/planner';

interface HeaderBarProps {
  theme: ThemeMode;
  fontMode: FontMode;
  displayName: string;
  userEmail: string | null;
  syncStatus: SyncStatus;
  onJumpToday: () => void;
  onToggleTheme: () => void;
  onChangeFontMode: (mode: FontMode) => void;
  onOpenRecurring: () => void;
  onOpenData: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
}

export function HeaderBar({
  theme,
  fontMode,
  displayName,
  userEmail,
  syncStatus,
  onJumpToday,
  onToggleTheme,
  onChangeFontMode,
  onOpenRecurring,
  onOpenData,
  onOpenSettings,
  onOpenAuth,
}: HeaderBarProps) {
  const logoSrc =
    theme === 'dark' ? '/brand/logo-full-dark.png' : '/brand/logo-full-light.png';

  const syncLabel =
    syncStatus === 'synced'
      ? 'Cloud synced'
      : syncStatus === 'syncing'
        ? 'Syncing...'
        : syncStatus === 'error'
          ? 'Sync error'
          : 'Local mode';

  return (
    <header className="topbar">
      <button
        type="button"
        className="brand-btn"
        onClick={onJumpToday}
        title="Jump to this week"
      >
        <img src={logoSrc} alt="11 Planner" className="brand-logo" />
        <span className="brand-meta">
          <span className="brand-sub">
            {displayName ? `${displayName}'s weekly system` : 'Weekly Habit & Task System'}
          </span>
        </span>
      </button>

      <div className="topbar-actions">
        <span className="sync-badge" title={userEmail ?? 'Saved locally in browser'}>
          {userEmail ? <Cloud size={14} /> : <CloudOff size={14} />}
          <span className={`sync-dot ${syncStatus}`} />
          <span>{syncLabel}</span>
        </span>

        <button type="button" className="pill-btn" onClick={onOpenRecurring}>
          <Repeat size={14} />
          <span>Recurring</span>
        </button>

        <button type="button" className="pill-btn" onClick={onOpenData}>
          <Download size={14} />
          <span>Backup</span>
        </button>

        <label className="font-pill" title="Switch planner font">
          <Type size={14} />
          <select
            className="font-select"
            aria-label="Font style"
            value={fontMode}
            onChange={(e) => onChangeFontMode(e.target.value as FontMode)}
          >
            {FONT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.shortLabel}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="pill-btn"
          onClick={onToggleTheme}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>

        <button type="button" className="pill-btn" onClick={onOpenSettings}>
          <Settings size={14} />
          <span>Settings</span>
        </button>

        <button type="button" className="pill-btn solid" onClick={onOpenAuth}>
          <User size={14} />
          <span>{userEmail ? 'Account' : 'Sign in'}</span>
        </button>
      </div>
    </header>
  );
}
