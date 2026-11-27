import { useState } from 'react';
import { ArrowRight, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { DayStats } from '../lib/analytics';
import { addDays, formatDisplayDate, getWeekdayLabel } from '../lib/dates';
import type { Priority, Task } from '../types/planner';
import { DonutChart } from './DonutChart';

interface DayCardsGridProps {
  weekDays: string[];
  dayStats: DayStats[];
  tasksByDate: Map<string, Task[]>;
  today: string;
  strictMode: boolean;
  onAddTask: (taskDate: string, title: string, priority: Priority) => void;
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (taskId: string, patch: { title?: string; priority?: Priority }) => void;
  onDeleteTask: (taskId: string) => void;
  onCarryTaskToDate: (taskId: string, targetDate: string) => void;
  onCarryUnfinishedFromDay: (fromDate: string, targetDate: string) => void;
}

const PRIO_CYCLE: Record<Priority, Priority> = {
  normal: 'high',
  high: 'low',
  low: 'normal',
};

const PRIO_LABEL: Record<Priority, string> = {
  high: 'High',
  normal: 'Med',
  low: 'Low',
};

export function DayCardsGrid({
  weekDays,
  dayStats,
  tasksByDate,
  today,
  strictMode,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onCarryTaskToDate,
  onCarryUnfinishedFromDay,
}: DayCardsGridProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [draftPrio, setDraftPrio] = useState<Record<string, Priority>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const submitTask = (dateIso: string) => {
    const title = (drafts[dateIso] ?? '').trim();
    if (!title) return;
    onAddTask(dateIso, title, draftPrio[dateIso] ?? 'normal');
    setDrafts((prev) => ({ ...prev, [dateIso]: '' }));
  };

  const startEdit = (t: Task) => {
    setEditingId(t.id);
    setEditTitle(t.title);
  };

  const commitEdit = (taskId: string) => {
    const trimmed = editTitle.trim();
    if (trimmed) {
      onUpdateTask(taskId, { title: trimmed });
    }
    setEditingId(null);
  };

  return (
    <section className="days-grid" aria-label="Daily task cards">
      {weekDays.map((ds, idx) => {
        const stats = dayStats[idx];
        const dayTasks = tasksByDate.get(ds) ?? [];
        const incompleteTasks = dayTasks.filter((t) => !t.completed);
        const nextDay = addDays(ds, 1);
        const prio = draftPrio[ds] ?? 'normal';

        return (
          <article
            key={ds}
            className={`day-card${ds === today ? ' now' : ''}`}
          >
            <div className="day-head">
              <b>{getWeekdayLabel(ds, 'long')}</b>
              <small>{formatDisplayDate(ds)}</small>
            </div>

            <div className="day-donut-wrap">
              <DonutChart
                percent={stats.percent}
                label={`${getWeekdayLabel(ds, 'long')} ${stats.percent} percent`}
              />
            </div>

            <div className="tasks-banner">
              <span>Tasks</span>
              <span>
                {stats.taskCompleted}/{stats.taskTotal}
              </span>
            </div>

            <div className="tasks-list">
              {dayTasks.length === 0 ? (
                <div className="empty-state">No tasks yet</div>
              ) : (
                dayTasks.map((task) => {
                  const isFuture = ds > today;
                  const disabled = strictMode && (isFuture || task.completed);
                  const titleTip = !strictMode
                    ? task.title
                    : isFuture
                      ? 'Strict mode: you can tick this on the day'
                      : task.completed
                        ? 'Strict mode: ticks are permanent'
                        : task.title;
                  const isEditing = editingId === task.id;

                  return (
                    <div
                      key={task.id}
                      className={`task-row${task.completed ? ' on' : ''}`}
                    >
                      <button
                        type="button"
                        className="cb"
                        aria-pressed={task.completed}
                        aria-label={task.title}
                        disabled={disabled}
                        title={titleTip}
                        onClick={() => onToggleTask(task.id)}
                      />

                      <div className="task-body">
                        {isEditing ? (
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <input
                              className="day-add-input"
                              value={editTitle}
                              maxLength={120}
                              onChange={(e) => setEditTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEdit(task.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              aria-label="Edit task title"
                              autoFocus
                            />
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => commitEdit(task.id)}
                              aria-label="Save task"
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel edit"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span
                              className="task-title"
                              onDoubleClick={() => startEdit(task)}
                              title="Double-click to edit"
                            >
                              {task.title}
                            </span>
                            {(task.priority !== 'normal' ||
                              task.carriedFromDate ||
                              task.recurringTemplateId) && (
                              <div className="task-meta-line">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateTask(task.id, {
                                      priority: PRIO_CYCLE[task.priority],
                                    })
                                  }
                                  title="Click to cycle priority"
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <span className={`prio-dot ${task.priority}`} />
                                  <span>{task.priority}</span>
                                </button>
                                {task.carriedFromDate && (
                                  <span>· from {formatDisplayDate(task.carriedFromDate)}</span>
                                )}
                                {task.recurringTemplateId && <span>· recurring</span>}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {!isEditing && (
                        <span className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => startEdit(task)}
                            aria-label={`Edit ${task.title}`}
                            title="Edit task"
                          >
                            <Pencil size={12} />
                          </button>
                          {!task.completed && (
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => onCarryTaskToDate(task.id, nextDay)}
                              aria-label={`Carry ${task.title} to next day`}
                              title={`Move to ${formatDisplayDate(nextDay)}`}
                            >
                              <ArrowRight size={12} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn danger"
                            onClick={() => onDeleteTask(task.id)}
                            aria-label={`Remove ${task.title}`}
                            title="Delete task"
                          >
                            <Trash2 size={12} />
                          </button>
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {incompleteTasks.length > 0 && ds <= today && (
              <button
                type="button"
                className="day-rollover-btn"
                onClick={() => onCarryUnfinishedFromDay(ds, nextDay)}
                title={`Move ${incompleteTasks.length} unfinished task(s) to ${formatDisplayDate(nextDay)}`}
              >
                <ArrowRight size={12} />
                <span>Carry {incompleteTasks.length} unfinished → next day</span>
              </button>
            )}

            <form
              className="day-add-form"
              onSubmit={(e) => {
                e.preventDefault();
                submitTask(ds);
              }}
            >
              <input
                className="day-add-input"
                maxLength={120}
                value={drafts[ds] ?? ''}
                onChange={(e) =>
                  setDrafts((prev) => ({ ...prev, [ds]: e.target.value }))
                }
                placeholder="Add a task"
                aria-label={`Add task for ${getWeekdayLabel(ds, 'long')}`}
              />
              <button
                type="button"
                className="day-prio-btn"
                onClick={() =>
                  setDraftPrio((prev) => ({
                    ...prev,
                    [ds]: PRIO_CYCLE[prio],
                  }))
                }
                title="Cycle task priority"
                aria-label={`Priority ${PRIO_LABEL[prio]}`}
              >
                {PRIO_LABEL[prio]}
              </button>
              <button
                type="submit"
                className="day-add-btn"
                aria-label={`Add task for ${getWeekdayLabel(ds, 'long')}`}
              >
                <Plus size={14} />
              </button>
            </form>
          </article>
        );
      })}
    </section>
  );
}
