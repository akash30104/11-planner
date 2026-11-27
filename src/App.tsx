import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Lock,
  Repeat,
  Unlock,
} from 'lucide-react';
import { AnalysisPanel } from './components/AnalysisPanel';
import { DayCardsGrid } from './components/DayCardsGrid';
import { DonutChart } from './components/DonutChart';
import { HabitTracker } from './components/HabitTracker';
import { HeaderBar } from './components/HeaderBar';
import {
  AuthModal,
  DataModal,
  RecurringModal,
  SettingsModal,
} from './components/Modals';
import { OverallBarChart } from './components/OverallBarChart';
import { usePlanner } from './hooks/usePlanner';
import { getDayStats, indexTasksByDate } from './lib/analytics';
import {
  addDays,
  formatDisplayDate,
  getWeekDays,
  getWeekStart,
} from './lib/dates';

type ActiveModal = 'settings' | 'recurring' | 'data' | 'auth' | null;

export default function App() {
  const planner = usePlanner();
  const [modal, setModal] = useState<ActiveModal>(null);
  const [showReflection, setShowReflection] = useState(false);
  const [savedPulse, setSavedPulse] = useState(false);
  const [bannerNote, setBannerNote] = useState<string | null>(null);

  const { state, today, currentWeekStart } = planner;
  const weekDays = useMemo(() => getWeekDays(currentWeekStart), [currentWeekStart]);
  const tasksByDate = useMemo(() => indexTasksByDate(state.tasks), [state.tasks]);

  const dayStats = useMemo(
    () => weekDays.map((ds) => getDayStats(state, ds, tasksByDate)),
    [state, tasksByDate, weekDays],
  );

  const weekTotals = useMemo(() => {
    const total = dayStats.reduce((sum, s) => sum + s.total, 0);
    const completed = dayStats.reduce((sum, s) => sum + s.completed, 0);
    return {
      total,
      completed,
      percent: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }, [dayStats]);

  const weekMeta = planner.getWeekMeta(currentWeekStart);

  // Keyboard shortcuts for fast week navigation when not inside an input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (modal !== null) return;

      if (e.key === 'ArrowLeft') {
        planner.setCurrentWeekStart((ws) => addDays(ws, -7));
      } else if (e.key === 'ArrowRight') {
        planner.setCurrentWeekStart((ws) => addDays(ws, 7));
      } else if (e.key.toLowerCase() === 't') {
        planner.setCurrentWeekStart(getWeekStart(today, state.settings.weekStartsOn));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, planner, state.settings.weekStartsOn, today]);

  const showNotice = (msg: string) => {
    setBannerNote(msg);
    window.setTimeout(() => setBannerNote(null), 3500);
  };

  return (
    <div className="app-shell">
      <HeaderBar
        theme={state.settings.theme}
        fontMode={planner.fontMode}
        displayName={state.settings.displayName}
        userEmail={planner.user?.email ?? null}
        syncStatus={planner.syncStatus}
        onJumpToday={() =>
          planner.setCurrentWeekStart(getWeekStart(today, state.settings.weekStartsOn))
        }
        onToggleTheme={() =>
          planner.updateSettings({
            theme: state.settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        onChangeFontMode={planner.setFontMode}
        onOpenRecurring={() => setModal('recurring')}
        onOpenData={() => setModal('data')}
        onOpenSettings={() => setModal('settings')}
        onOpenAuth={() => setModal('auth')}
      />

      {/* Week Navigation Bar */}
      <div className="wk-bar">
        <div className="wk-nav">
          <button
            type="button"
            className="wk-btn"
            onClick={() =>
              planner.setCurrentWeekStart(addDays(currentWeekStart, -7))
            }
          >
            <ChevronLeft size={16} />
            <span>Previous week</span>
          </button>

          <span className="wk-label">
            {formatDisplayDate(currentWeekStart)} –{' '}
            {formatDisplayDate(addDays(currentWeekStart, 6))}
          </span>

          <button
            type="button"
            className="wk-btn"
            onClick={() =>
              planner.setCurrentWeekStart(addDays(currentWeekStart, 7))
            }
          >
            <span>Next week</span>
            <ChevronRight size={16} />
          </button>

          <button
            type="button"
            className="wk-btn ghost"
            onClick={() =>
              planner.setCurrentWeekStart(
                getWeekStart(today, state.settings.weekStartsOn),
              )
            }
          >
            This week
          </button>
        </div>

        <div className="wk-actions">
          {state.recurringTemplates.some((rt) => rt.isActive) && (
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                const count = planner.populateRecurringForWeek(currentWeekStart);
                showNotice(
                  count > 0
                    ? `Populated ${count} recurring task(s) for this week.`
                    : 'All active recurring tasks are already in this week.',
                );
              }}
            >
              <Repeat size={14} />
              <span>Populate recurring</span>
            </button>
          )}

          <button
            type="button"
            className="pill-btn"
            onClick={() => {
              const moved = planner.rolloverWeekUnfinished(currentWeekStart);
              if (moved > 0) {
                planner.setCurrentWeekStart(addDays(currentWeekStart, 7));
                showNotice(`Moved ${moved} unfinished task(s) into next week.`);
              } else {
                showNotice('No unfinished tasks to roll over from this week.');
              }
            }}
            title="Move all unfinished tasks from this week into next week"
          >
            <ArrowRight size={14} />
            <span>Rollover unfinished</span>
          </button>
        </div>
      </div>

      {bannerNote && <div className="alert-box ok">{bannerNote}</div>}

      {/* Top Row: Weekly Metadata + Overall Progress Chart + Weekly Donut */}
      <div className="top-grid">
        <div className="card panel-card">
          <div className="col">
            <div>
              <div className="lbl">Start of the week</div>
              <input
                className="fld"
                type="date"
                value={currentWeekStart}
                onChange={(e) => planner.shiftWeekStartDate(e.target.value)}
                aria-label="Start of the week"
              />
            </div>

            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                void planner.uploadLocalToCloud();
                setSavedPulse(true);
                window.setTimeout(() => setSavedPulse(false), 1500);
              }}
            >
              <span>{savedPulse ? 'Saved ✓' : 'Save'}</span>
              <span style={{ fontSize: '0.78em', opacity: 0.78 }}>
                {planner.user ? 'Cloud + Local' : 'Local'}
              </span>
            </button>

            <button
              type="button"
              className="mode-chip"
              onClick={() =>
                planner.updateSettings({ strictMode: !state.settings.strictMode })
              }
              title="Click to toggle Strict Mode"
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {state.settings.strictMode ? <Lock size={13} /> : <Unlock size={13} />}
                <span>
                  {state.settings.strictMode ? 'Strict' : 'Flexible'}
                </span>
              </span>
              <span className="tag-badge" style={{ whiteSpace: 'nowrap' }}>
                {state.settings.strictMode ? 'On' : 'Off'}
              </span>
            </button>
          </div>

          <div className="col">
            <div>
              <div className="lbl">Weekly focus</div>
              <input
                className="fld"
                maxLength={120}
                value={weekMeta.focus}
                placeholder="What matters most?"
                aria-label="Weekly focus"
                onChange={(e) =>
                  planner.updateWeekMeta(currentWeekStart, { focus: e.target.value })
                }
              />
            </div>

            <div>
              <div className="lbl">Reward</div>
              <input
                className="fld"
                maxLength={120}
                value={weekMeta.reward}
                placeholder="Your treat"
                aria-label="Reward"
                onChange={(e) =>
                  planner.updateWeekMeta(currentWeekStart, { reward: e.target.value })
                }
              />
            </div>

            <div>
              <div className="lbl">
                <span>Affirmation</span>
                <button
                  type="button"
                  style={{ fontSize: '0.82em', textDecoration: 'underline', whiteSpace: 'nowrap' }}
                  onClick={() => setShowReflection((r) => !r)}
                >
                  {showReflection ? 'Hide' : '+ Notes'}
                </button>
              </div>
              <input
                className="fld"
                maxLength={120}
                value={weekMeta.affirmation}
                placeholder="One step at a time"
                aria-label="Affirmation"
                onChange={(e) =>
                  planner.updateWeekMeta(currentWeekStart, {
                    affirmation: e.target.value,
                  })
                }
              />
            </div>

            {(showReflection || weekMeta.reflection.length > 0) && (
              <div>
                <div className="lbl">Weekly reflection</div>
                <textarea
                  className="fld textarea-fld"
                  maxLength={1000}
                  value={weekMeta.reflection}
                  placeholder="Wins, lessons, adjustments..."
                  aria-label="Weekly reflection"
                  onChange={(e) =>
                    planner.updateWeekMeta(currentWeekStart, {
                      reflection: e.target.value,
                    })
                  }
                />
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="hdr hdr-center">Overall progress</div>
          <OverallBarChart stats={dayStats} />
        </div>

        <div className="card ov-card">
          <DonutChart
            percent={weekTotals.percent}
            label={`Weekly completion ${weekTotals.percent} percent`}
          />
          <small>
            {weekTotals.completed} / {weekTotals.total} completed
          </small>
        </div>
      </div>

      {/* Habit Tracker */}
      <HabitTracker
        habits={state.habits}
        habitLogs={state.habitLogs}
        weekStart={currentWeekStart}
        weekDays={weekDays}
        today={today}
        strictMode={state.settings.strictMode}
        onAddHabit={planner.addHabit}
        onUpdateHabit={planner.updateHabit}
        onToggleHabitLog={planner.toggleHabitLog}
        onMoveHabit={planner.moveHabit}
        onToggleArchiveHabit={planner.toggleArchiveHabit}
        onDeleteHabit={planner.deleteHabit}
      />

      {/* 7 Day Cards */}
      <DayCardsGrid
        weekDays={weekDays}
        dayStats={dayStats}
        tasksByDate={tasksByDate}
        today={today}
        strictMode={state.settings.strictMode}
        onAddTask={planner.addTask}
        onToggleTask={planner.toggleTask}
        onUpdateTask={planner.updateTask}
        onDeleteTask={planner.deleteTask}
        onCarryTaskToDate={planner.carryTaskToDate}
        onCarryUnfinishedFromDay={planner.carryUnfinishedFromDay}
      />

      {/* Analysis */}
      <AnalysisPanel
        state={state}
        weekStart={currentWeekStart}
        today={today}
        tasksByDate={tasksByDate}
        monthCursor={planner.monthCursor}
        onChangeMonth={(delta) =>
          planner.setMonthCursor((prev) => {
            const nextMonth = prev.month + delta;
            if (nextMonth < 0) return { year: prev.year - 1, month: 11 };
            if (nextMonth > 11) return { year: prev.year + 1, month: 0 };
            return { year: prev.year, month: nextMonth };
          })
        }
        onJumpToWeek={(ws) => planner.setCurrentWeekStart(ws)}
      />

      {/* Modals */}
      {modal === 'settings' && (
        <SettingsModal
          settings={state.settings}
          fontMode={planner.fontMode}
          onChangeSettings={planner.updateSettings}
          onChangeFontMode={planner.setFontMode}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'recurring' && (
        <RecurringModal
          templates={state.recurringTemplates}
          onAddTemplate={planner.addRecurringTemplate}
          onToggleTemplate={planner.toggleRecurringTemplate}
          onDeleteTemplate={planner.deleteRecurringTemplate}
          onPopulateWeek={() =>
            planner.populateRecurringForWeek(currentWeekStart)
          }
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'data' && (
        <DataModal
          state={state}
          today={today}
          onReplaceState={planner.replaceState}
          onImportLegacyLocal={planner.importLegacyFromLocalStorage}
          onLoadDemo={planner.loadDemoData}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'auth' && (
        <AuthModal
          user={planner.user}
          onSyncNow={planner.syncNow}
          onUploadLocalToCloud={planner.uploadLocalToCloud}
          onSignOut={planner.signOut}
          onClose={() => setModal(null)}
        />
      )}

      {/* Undo Toast */}
      {planner.undo && (
        <div className="toast" role="status">
          <span>{planner.undo.message}</span>
          <button
            type="button"
            onClick={() => {
              planner.undo?.restore();
              planner.dismissUndo();
            }}
          >
            Undo
          </button>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={planner.dismissUndo}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
