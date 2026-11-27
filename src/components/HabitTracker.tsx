import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { isHabitTicked, isHabitVisibleInWeek } from '../lib/analytics';
import { formatDisplayDate, getWeekdayLabel } from '../lib/dates';
import type { Habit, HabitLog } from '../types/planner';

interface HabitTrackerProps {
  habits: Habit[];
  habitLogs: Record<string, HabitLog>;
  weekStart: string;
  weekDays: string[];
  today: string;
  strictMode: boolean;
  onAddHabit: (name: string, targetPerWeek: number, category: string) => void;
  onUpdateHabit: (habitId: string, patch: { name?: string; targetPerWeek?: number; category?: string }) => void;
  onToggleHabitLog: (habitId: string, dateIso: string) => void;
  onMoveHabit: (habitId: string, direction: -1 | 1) => void;
  onToggleArchiveHabit: (habitId: string) => void;
  onDeleteHabit: (habitId: string) => void;
}

export function HabitTracker({
  habits,
  habitLogs,
  weekStart,
  weekDays,
  today,
  strictMode,
  onAddHabit,
  onUpdateHabit,
  onToggleHabitLog,
  onMoveHabit,
  onToggleArchiveHabit,
  onDeleteHabit,
}: HabitTrackerProps) {
  const [name, setName] = useState('');
  const [target, setTarget] = useState(7);
  const [category, setCategory] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTarget, setEditTarget] = useState(7);
  const [editCategory, setEditCategory] = useState('');

  const archivedCount = habits.filter((h) => h.archivedAt !== null).length;
  const visibleHabits = habits.filter((h) =>
    showArchived ? true : isHabitVisibleInWeek(h, weekStart),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAddHabit(trimmed, target, category.trim());
    setName('');
    setCategory('');
    setTarget(7);
  };

  const beginEdit = (h: Habit) => {
    setEditingId(h.id);
    setEditName(h.name);
    setEditTarget(h.targetPerWeek);
    setEditCategory(h.category);
  };

  const saveEdit = (habitId: string) => {
    const trimmed = editName.trim();
    if (trimmed) {
      onUpdateHabit(habitId, {
        name: trimmed,
        targetPerWeek: editTarget,
        category: editCategory.trim(),
      });
    }
    setEditingId(null);
  };

  return (
    <section className="card" aria-label="Habit tracker">
      <div className="hdr">
        <span>Habit tracker</span>
        {archivedCount > 0 && (
          <button
            type="button"
            className="tag-badge"
            onClick={() => setShowArchived((s) => !s)}
          >
            {showArchived ? 'Hide archived' : `Show archived (${archivedCount})`}
          </button>
        )}
      </div>

      <div className="scroll">
        <table className="habit-table">
          <thead>
            <tr>
              <th>Habit</th>
              {weekDays.map((ds) => (
                <th
                  key={ds}
                  className={ds === today ? 'today-col' : undefined}
                  title={formatDisplayDate(ds)}
                >
                  {getWeekdayLabel(ds, 'short')}
                </th>
              ))}
              <th>Progress</th>
            </tr>
          </thead>
          <tbody>
            {visibleHabits.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty-state">
                  No habits yet — add your first daily or weekly habit below.
                </td>
              </tr>
            ) : (
              visibleHabits.map((habit, idx) => {
                const tickedCount = weekDays.filter((ds) =>
                  isHabitTicked(habitLogs, habit.id, ds),
                ).length;
                const pct = Math.min(
                  100,
                  Math.round((tickedCount / Math.max(1, habit.targetPerWeek)) * 100),
                );
                const isEditing = editingId === habit.id;

                return (
                  <tr key={habit.id}>
                    <td>
                      {isEditing ? (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <input
                            className="day-add-input"
                            value={editName}
                            maxLength={80}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveEdit(habit.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            aria-label="Edit habit name"
                            autoFocus
                          />
                          <select
                            className="day-add-input"
                            style={{ flex: '0 0 auto', width: 76 }}
                            value={editTarget}
                            onChange={(e) => setEditTarget(Number(e.target.value))}
                            aria-label="Target days per week"
                          >
                            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                              <option key={n} value={n}>
                                {n}/7
                              </option>
                            ))}
                          </select>
                          <input
                            className="day-add-input"
                            style={{ flex: '0 0 95px' }}
                            value={editCategory}
                            maxLength={32}
                            placeholder="Tag"
                            onChange={(e) => setEditCategory(e.target.value)}
                            aria-label="Edit habit category"
                          />
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => saveEdit(habit.id)}
                            aria-label="Save habit changes"
                          >
                            <Check size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel habit edit"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <div className="habit-name-cell">
                          <div className="habit-name-main">
                            <span
                              style={{
                                fontWeight: 600,
                                opacity: habit.archivedAt ? 0.55 : 1,
                              }}
                            >
                              {habit.name}
                            </span>
                            {habit.category && (
                              <span className="tag-badge">{habit.category}</span>
                            )}
                            {habit.archivedAt && (
                              <span className="tag-badge">Archived</span>
                            )}
                          </div>
                          <span className="row-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => beginEdit(habit)}
                              aria-label={`Edit ${habit.name}`}
                              title="Edit habit"
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              disabled={idx === 0}
                              onClick={() => onMoveHabit(habit.id, -1)}
                              aria-label={`Move ${habit.name} up`}
                              title="Move up"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              disabled={idx === visibleHabits.length - 1}
                              onClick={() => onMoveHabit(habit.id, 1)}
                              aria-label={`Move ${habit.name} down`}
                              title="Move down"
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => onToggleArchiveHabit(habit.id)}
                              aria-label={
                                habit.archivedAt
                                  ? `Restore ${habit.name}`
                                  : `Archive ${habit.name}`
                              }
                              title={
                                habit.archivedAt
                                  ? 'Restore habit'
                                  : 'Archive (keeps past stats & streaks)'
                              }
                            >
                              {habit.archivedAt ? (
                                <ArchiveRestore size={13} />
                              ) : (
                                <Archive size={13} />
                              )}
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              onClick={() => onDeleteHabit(habit.id)}
                              aria-label={`Delete ${habit.name}`}
                              title="Delete permanently"
                            >
                              <Trash2 size={13} />
                            </button>
                          </span>
                        </div>
                      )}
                    </td>

                    {weekDays.map((ds) => {
                      const ticked = isHabitTicked(habitLogs, habit.id, ds);
                      const isFuture = ds > today;
                      const disabled = strictMode && (isFuture || ticked);
                      const title = !strictMode
                        ? `${habit.name} (${formatDisplayDate(ds)})`
                        : isFuture
                          ? 'Strict mode: you can tick this on the day'
                          : ticked
                            ? 'Strict mode: ticks are permanent'
                            : `${habit.name} (${formatDisplayDate(ds)})`;

                      return (
                        <td key={ds} className={ds === today ? 'today-col' : undefined}>
                          <button
                            type="button"
                            className="cb"
                            aria-pressed={ticked}
                            aria-label={`${habit.name}, ${getWeekdayLabel(ds, 'long')}`}
                            disabled={disabled}
                            title={title}
                            onClick={() => onToggleHabitLog(habit.id, ds)}
                          />
                        </td>
                      );
                    })}

                    <td>
                      <div className="pg">
                        <span className="pg-track">
                          <span className="pg-fill" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="pg-text">
                          {tickedCount}/{habit.targetPerWeek} · {pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <form className="add-row" onSubmit={handleSubmit}>
        <input
          className="grow"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          placeholder="Add a habit, e.g. Walk 8,000 steps"
          aria-label="New habit"
        />
        <select
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
          aria-label="Weekly target days"
        >
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <option key={n} value={n}>
              Target: {n}/wk
            </option>
          ))}
        </select>
        <input
          style={{ width: 175 }}
          value={category}
          maxLength={32}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Tag (optional)"
          aria-label="Habit tag"
        />
        <button type="submit">Add habit</button>
      </form>
    </section>
  );
}
