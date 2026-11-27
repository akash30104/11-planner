import type {
  FontMode,
  Habit,
  HabitLog,
  PlannerSettings,
  PlannerState,
  Priority,
  RecurringTemplate,
  Task,
  WeekMeta,
} from '../types/planner';
import { addDays, getWeekStart, todayIso } from './dates';
import { createSortableId, habitLogKey } from './ids';

const STORAGE_KEY = 'eleven-planner-state-v1';
const LEGACY_KEY = 'planner-bw-v3';
const FONT_MODE_KEY = 'eleven-planner-font-mode';

export function defaultSettings(): PlannerSettings {
  return {
    displayName: '',
    strictMode: false,
    weekStartsOn: 1,
    theme: 'light',
  };
}

export function createEmptyState(): PlannerState {
  return {
    settings: defaultSettings(),
    habits: [],
    habitLogs: {},
    weeks: {},
    tasks: [],
    recurringTemplates: [],
  };
}

export function loadFontMode(): FontMode {
  try {
    const raw = localStorage.getItem(FONT_MODE_KEY);
    if (raw === 'inter' || raw === 'sans' || raw === 'serif') return raw;
    return 'handwriting';
  } catch {
    return 'handwriting';
  }
}

export function saveFontMode(mode: FontMode): void {
  try {
    localStorage.setItem(FONT_MODE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalState(): PlannerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return normalizeState(JSON.parse(raw));
    }
    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (legacyRaw) {
      return convertLegacyState(JSON.parse(legacyRaw));
    }
  } catch {
    // Fall back to empty state
  }
  return createEmptyState();
}

export function saveLocalState(state: PlannerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasLegacyPrototypeData(): boolean {
  try {
    return Boolean(localStorage.getItem(LEGACY_KEY));
  } catch {
    return false;
  }
}

export function normalizeState(raw: unknown): PlannerState {
  const base = createEmptyState();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (obj.settings && typeof obj.settings === 'object') {
    const s = obj.settings as Record<string, unknown>;
    base.settings = {
      displayName: typeof s.displayName === 'string' ? s.displayName.slice(0, 80) : '',
      strictMode: Boolean(s.strictMode),
      weekStartsOn:
        typeof s.weekStartsOn === 'number' && s.weekStartsOn >= 0 && s.weekStartsOn <= 6
          ? s.weekStartsOn
          : 1,
      theme: s.theme === 'dark' ? 'dark' : 'light',
    };
  }

  if (Array.isArray(obj.habits)) {
    base.habits = obj.habits
      .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
      .map((h, idx): Habit => ({
        id: typeof h.id === 'string' && h.id ? h.id : createSortableId(),
        name: typeof h.name === 'string' ? h.name.trim().slice(0, 80) : 'Habit',
        targetPerWeek:
          typeof h.targetPerWeek === 'number' && h.targetPerWeek >= 1 && h.targetPerWeek <= 7
            ? h.targetPerWeek
            : 7,
        category: typeof h.category === 'string' ? h.category.slice(0, 32) : '',
        sortOrder: typeof h.sortOrder === 'number' ? h.sortOrder : idx,
        createdOn: typeof h.createdOn === 'string' ? h.createdOn : todayIso(),
        archivedAt: typeof h.archivedAt === 'string' ? h.archivedAt : null,
      }))
      .filter((h) => h.name.length > 0);
  }

  if (obj.habitLogs && typeof obj.habitLogs === 'object' && !Array.isArray(obj.habitLogs)) {
    for (const val of Object.values(obj.habitLogs as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const l = val as Record<string, unknown>;
      if (typeof l.habitId !== 'string' || typeof l.logDate !== 'string') continue;
      const key = habitLogKey(l.habitId, l.logDate);
      base.habitLogs[key] = {
        id: typeof l.id === 'string' && l.id ? l.id : createSortableId(),
        habitId: l.habitId,
        logDate: l.logDate,
        completed: Boolean(l.completed),
        completedAt: typeof l.completedAt === 'string' ? l.completedAt : new Date().toISOString(),
      };
    }
  }

  if (obj.weeks && typeof obj.weeks === 'object' && !Array.isArray(obj.weeks)) {
    for (const [k, val] of Object.entries(obj.weeks as Record<string, unknown>)) {
      if (!val || typeof val !== 'object') continue;
      const w = val as Record<string, unknown>;
      const weekStart = typeof w.weekStart === 'string' ? w.weekStart : k;
      base.weeks[weekStart] = {
        id: typeof w.id === 'string' && w.id ? w.id : createSortableId(),
        weekStart,
        focus: typeof w.focus === 'string' ? w.focus.slice(0, 120) : '',
        reward: typeof w.reward === 'string' ? w.reward.slice(0, 120) : '',
        affirmation: typeof w.affirmation === 'string' ? w.affirmation.slice(0, 120) : '',
        reflection: typeof w.reflection === 'string' ? w.reflection.slice(0, 1000) : '',
      };
    }
  }

  if (Array.isArray(obj.tasks)) {
    base.tasks = obj.tasks
      .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
      .map((t, idx): Task => {
        const p: Priority =
          t.priority === 'high' || t.priority === 'low' ? t.priority : 'normal';
        return {
          id: typeof t.id === 'string' && t.id ? t.id : createSortableId(),
          taskDate: typeof t.taskDate === 'string' ? t.taskDate : todayIso(),
          title: typeof t.title === 'string' ? t.title.trim().slice(0, 120) : '',
          completed: Boolean(t.completed),
          completedAt: typeof t.completedAt === 'string' ? t.completedAt : null,
          priority: p,
          sortOrder: typeof t.sortOrder === 'number' ? t.sortOrder : idx,
          carriedFromDate: typeof t.carriedFromDate === 'string' ? t.carriedFromDate : null,
          recurringTemplateId:
            typeof t.recurringTemplateId === 'string' ? t.recurringTemplateId : null,
        };
      })
      .filter((t) => t.title.length > 0);
  }

  if (Array.isArray(obj.recurringTemplates)) {
    base.recurringTemplates = obj.recurringTemplates
      .filter((rt): rt is Record<string, unknown> => Boolean(rt && typeof rt === 'object'))
      .map((rt): RecurringTemplate => ({
        id: typeof rt.id === 'string' && rt.id ? rt.id : createSortableId(),
        title: typeof rt.title === 'string' ? rt.title.trim().slice(0, 120) : '',
        priority: rt.priority === 'high' || rt.priority === 'low' ? rt.priority : 'normal',
        daysOfWeek: Array.isArray(rt.daysOfWeek)
          ? rt.daysOfWeek.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6)
          : [1, 2, 3, 4, 5],
        isActive: rt.isActive !== false,
      }))
      .filter((rt) => rt.title.length > 0);
  }

  return base;
}

interface LegacyWeekShape {
  f?: string;
  r?: string;
  a?: string;
  h?: Record<string, number[]>;
  t?: { t: string; d: number | boolean }[][];
}

export function convertLegacyState(raw: unknown): PlannerState {
  const state = createEmptyState();
  if (!raw || typeof raw !== 'object') return state;
  const obj = raw as { habits?: { id: string; name: string }[]; weeks?: Record<string, LegacyWeekShape> };

  const legacyHabits = Array.isArray(obj.habits) ? obj.habits : [];
  const weekEntries = obj.weeks && typeof obj.weeks === 'object' ? Object.entries(obj.weeks) : [];
  const sortedWeeks = weekEntries.map(([k]) => k).sort();
  const earliestWeek = sortedWeeks[0] ?? todayIso();

  state.habits = legacyHabits.map((h, idx) => ({
    id: String(h.id || createSortableId()),
    name: String(h.name || 'Habit').slice(0, 80),
    targetPerWeek: 7,
    category: '',
    sortOrder: idx,
    createdOn: earliestWeek,
    archivedAt: null,
  }));

  for (const [weekStart, w] of weekEntries) {
    if (!w || typeof w !== 'object') continue;
    const meta: WeekMeta = {
      id: createSortableId(),
      weekStart,
      focus: String(w.f || '').slice(0, 120),
      reward: String(w.r || '').slice(0, 120),
      affirmation: String(w.a || '').slice(0, 120),
      reflection: '',
    };
    state.weeks[weekStart] = meta;

    if (w.h && typeof w.h === 'object') {
      for (const [habitId, arr] of Object.entries(w.h)) {
        if (!Array.isArray(arr)) continue;
        arr.forEach((ticked, dayIdx) => {
          if (!ticked) return;
          const date = addDays(weekStart, dayIdx);
          const log: HabitLog = {
            id: createSortableId(),
            habitId,
            logDate: date,
            completed: true,
            completedAt: new Date().toISOString(),
          };
          state.habitLogs[habitLogKey(habitId, date)] = log;
        });
      }
    }

    if (Array.isArray(w.t)) {
      w.t.forEach((dayTasks, dayIdx) => {
        if (!Array.isArray(dayTasks)) return;
        const date = addDays(weekStart, dayIdx);
        dayTasks.forEach((item, taskIdx) => {
          if (!item || typeof item.t !== 'string' || !item.t.trim()) return;
          state.tasks.push({
            id: createSortableId(),
            taskDate: date,
            title: item.t.trim().slice(0, 120),
            completed: Boolean(item.d),
            completedAt: item.d ? new Date().toISOString() : null,
            priority: 'normal',
            sortOrder: taskIdx,
            carriedFromDate: null,
            recurringTemplateId: null,
          });
        });
      });
    }
  }

  return state;
}

export function importAnyJson(jsonText: string): PlannerState {
  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  if (parsed && typeof parsed === 'object' && 'weeks' in parsed && !('tasks' in parsed)) {
    return convertLegacyState(parsed);
  }
  return normalizeState(parsed);
}

export function exportStateAsJson(state: PlannerState): string {
  return JSON.stringify(
    {
      app: '11 Planner',
      version: 1,
      exportedAt: new Date().toISOString(),
      ...state,
    },
    null,
    2,
  );
}

function csvEscape(val: string): string {
  if (/[",\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function exportStateAsCsv(state: PlannerState): string {
  const lines = ['type,date,name,completed,priority,category,notes'];

  const habitById = new Map(state.habits.map((h) => [h.id, h]));
  for (const log of Object.values(state.habitLogs)) {
    if (!log.completed) continue;
    const habit = habitById.get(log.habitId);
    if (!habit) continue;
    lines.push(
      [
        'habit',
        log.logDate,
        csvEscape(habit.name),
        'true',
        '',
        csvEscape(habit.category),
        `target ${habit.targetPerWeek}/7`,
      ].join(','),
    );
  }

  for (const task of state.tasks) {
    lines.push(
      [
        'task',
        task.taskDate,
        csvEscape(task.title),
        String(task.completed),
        task.priority,
        '',
        task.carriedFromDate ? `carried from ${task.carriedFromDate}` : '',
      ].join(','),
    );
  }

  return lines.join('\n');
}

export function createDemoState(now: Date = new Date()): PlannerState {
  const t = todayIso(now);
  const thisWeek = getWeekStart(t, 1);
  const lastWeek = addDays(thisWeek, -7);

  const h1: Habit = {
    id: createSortableId(),
    name: 'Walk 8,000 steps',
    targetPerWeek: 6,
    category: 'Health',
    sortOrder: 0,
    createdOn: lastWeek,
    archivedAt: null,
  };
  const h2: Habit = {
    id: createSortableId(),
    name: 'Deep work (90 mins)',
    targetPerWeek: 5,
    category: 'Focus',
    sortOrder: 1,
    createdOn: lastWeek,
    archivedAt: null,
  };
  const h3: Habit = {
    id: createSortableId(),
    name: 'Read 20 pages',
    targetPerWeek: 7,
    category: 'Growth',
    sortOrder: 2,
    createdOn: lastWeek,
    archivedAt: null,
  };

  const logs: Record<string, HabitLog> = {};
  const addLog = (habitId: string, date: string) => {
    if (date > t) return;
    logs[habitLogKey(habitId, date)] = {
      id: createSortableId(),
      habitId,
      logDate: date,
      completed: true,
      completedAt: new Date().toISOString(),
    };
  };

  [0, 1, 2, 4, 5, 6].forEach((d) => addLog(h1.id, addDays(lastWeek, d)));
  [0, 1, 2, 3, 4].forEach((d) => addLog(h2.id, addDays(lastWeek, d)));
  [0, 2, 3, 4, 5].forEach((d) => addLog(h3.id, addDays(lastWeek, d)));

  [0, 1, 2, 3, 4].forEach((d) => {
    addLog(h1.id, addDays(thisWeek, d));
    if (d !== 2) addLog(h2.id, addDays(thisWeek, d));
    addLog(h3.id, addDays(thisWeek, d));
  });

  const tasks: Task[] = [
    {
      id: createSortableId(),
      taskDate: lastWeek,
      title: 'Plan Q4 sprint milestones',
      completed: true,
      completedAt: new Date().toISOString(),
      priority: 'high',
      sortOrder: 0,
      carriedFromDate: null,
      recurringTemplateId: null,
    },
    {
      id: createSortableId(),
      taskDate: addDays(lastWeek, 2),
      title: 'Clear inbox to zero',
      completed: true,
      completedAt: new Date().toISOString(),
      priority: 'normal',
      sortOrder: 0,
      carriedFromDate: null,
      recurringTemplateId: null,
    },
    {
      id: createSortableId(),
      taskDate: thisWeek,
      title: 'Ship weekly product review',
      completed: true,
      completedAt: new Date().toISOString(),
      priority: 'high',
      sortOrder: 0,
      carriedFromDate: null,
      recurringTemplateId: null,
    },
    {
      id: createSortableId(),
      taskDate: t,
      title: 'Review weekly goals & priorities',
      completed: false,
      completedAt: null,
      priority: 'high',
      sortOrder: 0,
      carriedFromDate: null,
      recurringTemplateId: null,
    },
    {
      id: createSortableId(),
      taskDate: t,
      title: '30m mobility & stretch session',
      completed: true,
      completedAt: new Date().toISOString(),
      priority: 'normal',
      sortOrder: 1,
      carriedFromDate: null,
      recurringTemplateId: null,
    },
    {
      id: createSortableId(),
      taskDate: addDays(t, 1),
      title: 'Prep weekend reset checklist',
      completed: false,
      completedAt: null,
      priority: 'low',
      sortOrder: 0,
      carriedFromDate: null,
      recurringTemplateId: null,
    },
  ];

  const weeks: Record<string, WeekMeta> = {
    [lastWeek]: {
      id: createSortableId(),
      weekStart: lastWeek,
      focus: 'Build steady morning momentum',
      reward: 'Sunday coffee & bookstore trip',
      affirmation: 'Consistency beats intensity.',
      reflection: 'Protected mornings made deep work effortless.',
    },
    [thisWeek]: {
      id: createSortableId(),
      weekStart: thisWeek,
      focus: 'Finish top priorities before noon',
      reward: 'Movie night & favorite dinner',
      affirmation: 'One intentional step at a time.',
      reflection: '',
    },
  };

  const recurringTemplates: RecurringTemplate[] = [
    {
      id: createSortableId(),
      title: 'Top 3 priorities check-in',
      priority: 'high',
      daysOfWeek: [1, 3, 5],
      isActive: true,
    },
  ];

  return {
    settings: defaultSettings(),
    habits: [h1, h2, h3],
    habitLogs: logs,
    weeks,
    tasks,
    recurringTemplates,
  };
}
