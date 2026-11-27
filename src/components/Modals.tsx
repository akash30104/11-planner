import { useEffect, useState, type ReactNode } from 'react';
import {
  Check,
  Printer,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import {
  exportStateAsCsv,
  exportStateAsJson,
  hasLegacyPrototypeData,
  importAnyJson,
} from '../lib/storage';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import {
  FONT_OPTIONS,
  type FontMode,
  type PlannerSettings,
  type PlannerState,
  type Priority,
  type RecurringTemplate,
} from '../types/planner';

function ModalFrame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="hdr">
          <span>{title}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            style={{ color: 'var(--surface)' }}
          >
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

/* ==================== SETTINGS MODAL ==================== */
interface SettingsModalProps {
  settings: PlannerSettings;
  fontMode: FontMode;
  onChangeSettings: (patch: Partial<PlannerSettings>) => void;
  onChangeFontMode: (mode: FontMode) => void;
  onOpenRecurring: () => void;
  onOpenData: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  fontMode,
  onChangeSettings,
  onChangeFontMode,
  onOpenRecurring,
  onOpenData,
  onClose,
}: SettingsModalProps) {
  return (
    <ModalFrame title="Planner Settings" onClose={onClose}>
      <div className="field-group">
        <label className="field-label" htmlFor="set-name">
          Your name
        </label>
        <input
          id="set-name"
          className="fld fld-left"
          value={settings.displayName}
          maxLength={80}
          placeholder="e.g. Akash"
          onChange={(e) => onChangeSettings({ displayName: e.target.value })}
        />
      </div>

      <div className="toggle-row">
        <div>
          <div className="field-label">Strict Mode</div>
          <div className="field-help">
            {settings.strictMode
              ? 'Enabled: ticks are permanent and future days cannot be checked.'
              : 'Off (Flexible): check, uncheck, and plan any day freely.'}
          </div>
        </div>
        <button
          type="button"
          className="cb"
          aria-pressed={settings.strictMode}
          aria-label="Toggle Strict Mode"
          onClick={() => onChangeSettings({ strictMode: !settings.strictMode })}
        />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="set-wso">
          Default week starts on
        </label>
        <select
          id="set-wso"
          className="fld fld-left"
          value={settings.weekStartsOn}
          onChange={(e) =>
            onChangeSettings({ weekStartsOn: Number(e.target.value) })
          }
        >
          <option value={1}>Monday</option>
          <option value={0}>Sunday</option>
          <option value={6}>Saturday</option>
        </select>
      </div>

      <div className="field-group">
        <span className="field-label">App font</span>
        <div className="segmented">
          {FONT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={fontMode === opt.id ? 'active' : undefined}
              style={{ fontFamily: opt.previewFamily }}
              onClick={() => onChangeFontMode(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field-group">
        <span className="field-label">Appearance</span>
        <div className="segmented">
          <button
            type="button"
            className={settings.theme === 'light' ? 'active' : undefined}
            onClick={() => onChangeSettings({ theme: 'light' })}
          >
            Light Paper
          </button>
          <button
            type="button"
            className={settings.theme === 'dark' ? 'active' : undefined}
            onClick={() => onChangeSettings({ theme: 'dark' })}
          >
            Dark Ink
          </button>
        </div>
      </div>

      <div className="field-group" style={{ borderTop: '1px solid var(--border-light)', paddingTop: 10 }}>
        <span className="field-label">Planner tools</span>
        <div className="segmented">
          <button type="button" onClick={onOpenRecurring}>
            Recurring tasks
          </button>
          <button type="button" onClick={onOpenData}>
            Backup &amp; import
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ==================== RECURRING MODAL ==================== */
interface RecurringModalProps {
  templates: RecurringTemplate[];
  onAddTemplate: (title: string, priority: Priority, daysOfWeek: number[]) => void;
  onToggleTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
  onPopulateWeek: () => number;
  onClose: () => void;
}

const WEEKDAY_CHIPS = [
  { d: 1, label: 'Mon' },
  { d: 2, label: 'Tue' },
  { d: 3, label: 'Wed' },
  { d: 4, label: 'Thu' },
  { d: 5, label: 'Fri' },
  { d: 6, label: 'Sat' },
  { d: 0, label: 'Sun' },
];

export function RecurringModal({
  templates,
  onAddTemplate,
  onToggleTemplate,
  onDeleteTemplate,
  onPopulateWeek,
  onClose,
}: RecurringModalProps) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('normal');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [statusMsg, setStatusMsg] = useState('');

  const toggleDay = (d: number) => {
    setDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d],
    );
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || days.length === 0) return;
    onAddTemplate(trimmed, priority, days);
    setTitle('');
    setStatusMsg('Routine added. Click "Populate active routines" to fill this week.');
  };

  return (
    <ModalFrame title="Recurring Tasks" onClose={onClose}>
      <form onSubmit={handleAdd} style={{ display: 'grid', gap: 10 }}>
        <div className="field-group">
          <label className="field-label" htmlFor="rec-title">
            New routine task
          </label>
          <input
            id="rec-title"
            className="fld fld-left"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Plan top 3 priorities"
          />
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {WEEKDAY_CHIPS.map((c) => {
            const active = days.includes(c.d);
            return (
              <button
                key={c.d}
                type="button"
                className={`pill-btn${active ? ' solid' : ''}`}
                onClick={() => toggleDay(c.d)}
              >
                {c.label}
              </button>
            );
          })}
          <select
            className="fld"
            style={{ width: 'auto' }}
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            aria-label="Routine priority"
          >
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>

        <button type="submit" className="wk-btn" style={{ justifyContent: 'center' }}>
          Add recurring task
        </button>
      </form>

      <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 10 }}>
        <div className="ln" style={{ borderBottom: 0 }}>
          <span className="field-label">Saved routines ({templates.length})</span>
          <button
            type="button"
            className="pill-btn solid"
            onClick={() => {
              const added = onPopulateWeek();
              setStatusMsg(
                added > 0
                  ? `Added ${added} recurring task(s) to this week.`
                  : 'All active routines are already present this week.',
              );
            }}
          >
            Populate this week
          </button>
        </div>

        {statusMsg && <div className="alert-box ok">{statusMsg}</div>}

        {templates.length === 0 ? (
          <p className="empty-state">No recurring task routines yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
            {templates.map((tpl) => (
              <div key={tpl.id} className="toggle-row">
                <div>
                  <div style={{ fontWeight: 700, opacity: tpl.isActive ? 1 : 0.55 }}>
                    {tpl.title}
                  </div>
                  <div className="field-help">
                    {WEEKDAY_CHIPS.filter((c) => tpl.daysOfWeek.includes(c.d))
                      .map((c) => c.label)
                      .join(', ')}{' '}
                    · {tpl.priority}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => onToggleTemplate(tpl.id)}
                  >
                    {tpl.isActive ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    aria-label={`Delete ${tpl.title}`}
                    onClick={() => onDeleteTemplate(tpl.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

/* ==================== DATA & BACKUP MODAL ==================== */
interface DataModalProps {
  state: PlannerState;
  today: string;
  onReplaceState: (next: PlannerState) => void;
  onImportLegacyLocal: () => boolean;
  onLoadDemo: () => void;
  onClose: () => void;
}

export function DataModal({
  state,
  today,
  onReplaceState,
  onImportLegacyLocal,
  onLoadDemo,
  onClose,
}: DataModalProps) {
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const legacyDetected = hasLegacyPrototypeData();

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = importAnyJson(text);
      onReplaceState(parsed);
      setMsg({
        kind: 'ok',
        text: `Imported ${parsed.habits.length} habit(s) and ${parsed.tasks.length} task(s).`,
      });
    } catch (err) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not parse JSON file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <ModalFrame title="Backup, Import & Print" onClose={onClose}>
      {msg && (
        <div className={`alert-box ${msg.kind === 'err' ? 'err' : 'ok'}`}>
          {msg.text}
        </div>
      )}

      <div className="segmented">
        <button
          type="button"
          onClick={() =>
            downloadFile(
              exportStateAsJson(state),
              `11-planner-backup-${today}.json`,
              'application/json',
            )
          }
        >
          Export JSON backup
        </button>
        <button
          type="button"
          onClick={() =>
            downloadFile(
              exportStateAsCsv(state),
              `11-planner-export-${today}.csv`,
              'text/csv;charset=utf-8',
            )
          }
        >
          Export CSV
        </button>
      </div>

      <label className="pill-btn" style={{ justifyContent: 'center', cursor: 'pointer' }}>
        <Upload size={15} />
        <span>Import JSON (11 Planner or legacy planner-bw-v3)</span>
        <input
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={handleImport}
        />
      </label>

      {legacyDetected && (
        <button
          type="button"
          className="pill-btn"
          style={{ justifyContent: 'center' }}
          onClick={() => {
            const ok = onImportLegacyLocal();
            setMsg(
              ok
                ? { kind: 'ok', text: 'Imported existing local planner-bw-v3 data.' }
                : { kind: 'err', text: 'No legacy prototype data found.' },
            );
          }}
        >
          Import from browser prototype (planner-bw-v3)
        </button>
      )}

      <div className="segmented">
        <button
          type="button"
          onClick={() => {
            onLoadDemo();
            setMsg({ kind: 'ok', text: 'Sample two-week planner loaded.' });
          }}
        >
          Load sample week
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            setTimeout(() => window.print(), 100);
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Printer size={14} /> Print weekly sheet
          </span>
        </button>
      </div>
    </ModalFrame>
  );
}

/* ==================== AUTH MODAL ==================== */
interface AuthModalProps {
  user: User | null;
  onSyncNow: () => Promise<void>;
  onUploadLocalToCloud: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export function AuthModal({
  user,
  onSyncNow,
  onUploadLocalToCloud,
  onSignOut,
  onClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setNotice(null);
    setNeedsConfirmation(false);

    try {
      const cleanEmail = email.trim();
      if (mode === 'magic') {
        const { error } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        setNotice({
          kind: 'ok',
          text: `Magic sign-in link sent to ${cleanEmail}. Check your inbox!`,
        });
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: displayName.trim() ? { display_name: displayName.trim() } : undefined,
          },
        });
        if (error) throw error;
        if (!data.session) {
          setNeedsConfirmation(true);
          setNotice({
            kind: 'ok',
            text: `Account created! Please check ${cleanEmail} to confirm your email before signing in.`,
          });
        } else {
          setNotice({ kind: 'ok', text: 'Signed up and connected to Supabase!' });
          onClose();
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;
        setNotice({ kind: 'ok', text: 'Signed in and syncing...' });
        onClose();
      }
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Authentication failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!supabase || !email.trim()) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setNotice({ kind: 'ok', text: 'Confirmation email resent.' });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to resend.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="11 Planner · Supabase Cloud" onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <img
          src="/brand/11-planner-logo.jpg"
          alt="11 Planner emblem"
          style={{
            height: 76,
            borderRadius: 10,
            border: '1px solid var(--border)',
          }}
        />
      </div>

      {!isSupabaseConfigured ? (
        <div className="alert-box err">
          Supabase environment variables are not configured. Running in Local Mode.
        </div>
      ) : user ? (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="alert-box ok">
            Signed in as <b>{user.email}</b>
          </div>
          {notice && (
            <div className={`alert-box ${notice.kind === 'err' ? 'err' : 'ok'}`}>
              {notice.text}
            </div>
          )}
          <button
            type="button"
            className="pill-btn"
            style={{ justifyContent: 'center' }}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSyncNow();
                setNotice({ kind: 'ok', text: 'Synced latest data from cloud.' });
              } catch (err) {
                setNotice({
                  kind: 'err',
                  text: err instanceof Error ? err.message : 'Sync failed.',
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            <RefreshCw size={14} /> Pull latest from Supabase
          </button>
          <button
            type="button"
            className="pill-btn"
            style={{ justifyContent: 'center' }}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onUploadLocalToCloud();
                setNotice({ kind: 'ok', text: 'Local workspace pushed to Supabase!' });
              } catch (err) {
                setNotice({
                  kind: 'err',
                  text: err instanceof Error ? err.message : 'Upload failed.',
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            <Check size={14} /> Push current state to Supabase
          </button>
          <button
            type="button"
            className="wk-btn"
            style={{ justifyContent: 'center' }}
            onClick={async () => {
              await onSignOut();
              onClose();
            }}
          >
            Sign out (keep local copy)
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 10 }}>
          <div className="segmented" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <button
              type="button"
              className={mode === 'signin' ? 'active' : undefined}
              onClick={() => setMode('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === 'signup' ? 'active' : undefined}
              onClick={() => setMode('signup')}
            >
              Create account
            </button>
            <button
              type="button"
              className={mode === 'magic' ? 'active' : undefined}
              onClick={() => setMode('magic')}
            >
              Magic link
            </button>
          </div>

          {notice && (
            <div className={`alert-box ${notice.kind === 'err' ? 'err' : 'ok'}`}>
              {notice.text}
            </div>
          )}

          {mode === 'signup' && (
            <div className="field-group">
              <label className="field-label" htmlFor="auth-name">
                Display name (optional)
              </label>
              <input
                id="auth-name"
                className="fld fld-left"
                value={displayName}
                maxLength={80}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Akash"
              />
            </div>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="auth-email">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              className="fld fld-left"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          {mode !== 'magic' && (
            <div className="field-group">
              <label className="field-label" htmlFor="auth-pass">
                Password
              </label>
              <input
                id="auth-pass"
                type="password"
                required
                minLength={6}
                className="fld fld-left"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="wk-btn"
            style={{ justifyContent: 'center' }}
          >
            {busy
              ? 'Please wait...'
              : mode === 'magic'
                ? 'Send magic link'
                : mode === 'signup'
                  ? 'Create account'
                  : 'Sign in with Supabase'}
          </button>

          {needsConfirmation && (
            <button
              type="button"
              className="pill-btn"
              style={{ justifyContent: 'center' }}
              disabled={busy}
              onClick={handleResend}
            >
              Resend confirmation email
            </button>
          )}

          <p className="field-help" style={{ margin: 0, textAlign: 'center' }}>
            You can also keep using 11 Planner immediately in Local Mode without signing in.
          </p>
        </form>
      )}
    </ModalFrame>
  );
}
