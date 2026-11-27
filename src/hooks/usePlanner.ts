import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { addDays, getWeekDays, getWeekStart, parseIsoDate, todayIso } from '../lib/dates';
import { createSortableId, habitLogKey } from '../lib/ids';
import {
  convertLegacyState,
  createDemoState,
  loadFontMode,
  loadLocalState,
  saveFontMode,
  saveLocalState,
} from '../lib/storage';
import { supabase } from '../lib/supabaseClient';
import {
  deleteCloudHabit,
  deleteCloudRecurringTemplate,
  deleteCloudTask,
  fetchCloudState,
  pushLocalStateToCloud,
  upsertCloudHabit,
  upsertCloudHabitLog,
  upsertCloudHabitsOrder,
  upsertCloudRecurringTemplate,
  upsertCloudSettings,
  upsertCloudTask,
  upsertCloudTasks,
  upsertCloudWeekMeta,
} from '../lib/supabaseSync';
import type {
  FontMode,
  Habit,
  HabitLog,
  PlannerSettings,
  PlannerState,
  Priority,
  RecurringTemplate,
  SyncStatus,
  Task,
  WeekMeta,
} from '../types/planner';

export interface UndoEntry {
  message: string;
  restore: () => void;
}

function mergeStates(cloud: PlannerState, local: PlannerState): PlannerState {
  const habitIds = new Set(cloud.habits.map((h) => h.id));
  const mergedHabits = [...cloud.habits];
  for (const h of local.habits) {
    if (!habitIds.has(h.id)) mergedHabits.push(h);
  }

  const mergedLogs = { ...local.habitLogs, ...cloud.habitLogs };

  const mergedWeeks = { ...local.weeks };
  for (const [k, cw] of Object.entries(cloud.weeks)) {
    const lw = mergedWeeks[k];
    mergedWeeks[k] = lw
      ? {
          id: cw.id,
          weekStart: k,
          focus: cw.focus || lw.focus,
          reward: cw.reward || lw.reward,
          affirmation: cw.affirmation || lw.affirmation,
          reflection: cw.reflection || lw.reflection,
        }
      : cw;
  }

  const tplIds = new Set(cloud.recurringTemplates.map((t) => t.id));
  const mergedTemplates = [...cloud.recurringTemplates];
  for (const t of local.recurringTemplates) {
    if (!tplIds.has(t.id)) mergedTemplates.push(t);
  }

  const taskIds = new Set(cloud.tasks.map((t) => t.id));
  const recurringKeys = new Set(
    cloud.tasks
      .filter((t) => t.recurringTemplateId)
      .map((t) => `${t.recurringTemplateId}::${t.taskDate}`),
  );
  const mergedTasks = [...cloud.tasks];
  for (const t of local.tasks) {
    if (taskIds.has(t.id)) continue;
    if (
      t.recurringTemplateId &&
      recurringKeys.has(`${t.recurringTemplateId}::${t.taskDate}`)
    ) {
      continue;
    }
    mergedTasks.push(t);
  }

  const cloudHasSettings =
    cloud.habits.length > 0 ||
    cloud.tasks.length > 0 ||
    Object.keys(cloud.weeks).length > 0 ||
    Boolean(cloud.settings.displayName);

  return {
    settings: cloudHasSettings ? cloud.settings : local.settings,
    habits: mergedHabits,
    habitLogs: mergedLogs,
    weeks: mergedWeeks,
    tasks: mergedTasks,
    recurringTemplates: mergedTemplates,
  };
}

export function usePlanner() {
  const [state, setState] = useState<PlannerState>(() => loadLocalState());
  const stateRef = useRef<PlannerState>(state);
  stateRef.current = state;

  const [fontMode, setFontMode] = useState<FontMode>(() => loadFontMode());
  const [today, setToday] = useState<string>(() => todayIso());
  const [currentWeekStart, setCurrentWeekStart] = useState<string>(() =>
    getWeekStart(todayIso(), state.settings.weekStartsOn),
  );
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null);
  userRef.current = user;

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [undo, setUndo] = useState<UndoEntry | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const weekSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
  }, [state.settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.font = fontMode;
    saveFontMode(fontMode);
  }, [fontMode]);

  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  useEffect(() => {
    const checkDate = () => {
      const next = todayIso();
      setToday((prev) => (prev === next ? prev : next));
    };
    const timer = window.setInterval(checkDate, 60_000);
    window.addEventListener('focus', checkDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', checkDate);
    };
  }, []);

  const showUndo = useCallback((entry: UndoEntry) => {
    setUndo(entry);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndo(null), 5000);
  }, []);

  const runCloudOp = useCallback(async (op: (uid: string) => Promise<void>) => {
    const activeUser = userRef.current;
    if (!activeUser) return;
    setSyncStatus('syncing');
    try {
      await op(activeUser.id);
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  }, []);

  const loadAndMergeFromCloud = useCallback(
    async (uid: string, localSnapshot: PlannerState) => {
      setSyncStatus('syncing');
      try {
        const cloud = await fetchCloudState(uid);
        const cloudIsEmpty =
          cloud.habits.length === 0 &&
          cloud.tasks.length === 0 &&
          Object.keys(cloud.weeks).length === 0 &&
          cloud.recurringTemplates.length === 0;
        const localHasData =
          localSnapshot.habits.length > 0 ||
          localSnapshot.tasks.length > 0 ||
          Object.keys(localSnapshot.weeks).length > 0;

        if (cloudIsEmpty && localHasData) {
          await pushLocalStateToCloud(uid, localSnapshot);
          setState(localSnapshot);
        } else if (!cloudIsEmpty && localHasData) {
          const merged = mergeStates(cloud, localSnapshot);
          await pushLocalStateToCloud(uid, merged);
          setState(merged);
        } else {
          setState(cloud);
        }
        setSyncStatus('synced');
      } catch {
        setSyncStatus('error');
      }
    },
    [],
  );

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const sessionUser = data.session?.user ?? null;
      setUser(sessionUser);
      userRef.current = sessionUser;
      if (sessionUser) {
        void loadAndMergeFromCloud(sessionUser.id, loadLocalState());
      } else {
        setSyncStatus('local');
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const sessionUser = session?.user ?? null;
      setUser(sessionUser);
      userRef.current = sessionUser;
      if (sessionUser && (event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
        void loadAndMergeFromCloud(sessionUser.id, stateRef.current);
      } else if (!sessionUser) {
        setSyncStatus('local');
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadAndMergeFromCloud]);

  const updateSettings = useCallback(
    (patch: Partial<PlannerSettings>) => {
      const nextSettings = { ...stateRef.current.settings, ...patch };
      setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
      void runCloudOp((uid) => upsertCloudSettings(uid, nextSettings));
    },
    [runCloudOp],
  );

  const getWeekMeta = useCallback(
    (weekStart: string): WeekMeta =>
      state.weeks[weekStart] ?? {
        id: createSortableId(),
        weekStart,
        focus: '',
        reward: '',
        affirmation: '',
        reflection: '',
      },
    [state.weeks],
  );

  const updateWeekMeta = useCallback(
    (weekStart: string, patch: Partial<Omit<WeekMeta, 'id' | 'weekStart'>>) => {
      const existing = stateRef.current.weeks[weekStart] ?? {
        id: createSortableId(),
        weekStart,
        focus: '',
        reward: '',
        affirmation: '',
        reflection: '',
      };
      const updated: WeekMeta = { ...existing, ...patch };
      setState((prev) => ({
        ...prev,
        weeks: { ...prev.weeks, [weekStart]: updated },
      }));

      if (weekSaveTimerRef.current) window.clearTimeout(weekSaveTimerRef.current);
      weekSaveTimerRef.current = window.setTimeout(() => {
        void runCloudOp((uid) => upsertCloudWeekMeta(uid, updated));
      }, 450);
    },
    [runCloudOp],
  );

  const shiftWeekStartDate = useCallback(
    (newStart: string) => {
      if (!newStart) return;
      const existingOld = stateRef.current.weeks[currentWeekStart];
      if (existingOld && !stateRef.current.weeks[newStart]) {
        const movedWeek: WeekMeta = { ...existingOld, weekStart: newStart };
        setState((prev) => {
          const nextWeeks = { ...prev.weeks };
          nextWeeks[newStart] = movedWeek;
          delete nextWeeks[currentWeekStart];
          return { ...prev, weeks: nextWeeks };
        });
        void runCloudOp((uid) => upsertCloudWeekMeta(uid, movedWeek));
      }
      setCurrentWeekStart(newStart);
    },
    [currentWeekStart, runCloudOp],
  );

  const addHabit = useCallback(
    (name: string, targetPerWeek: number, category: string) => {
      const habit: Habit = {
        id: createSortableId(),
        name: name.trim().slice(0, 80),
        targetPerWeek: Math.max(1, Math.min(7, targetPerWeek)),
        category: category.trim().slice(0, 32),
        sortOrder: stateRef.current.habits.length,
        createdOn: currentWeekStart < today ? currentWeekStart : today,
        archivedAt: null,
      };
      setState((prev) => ({ ...prev, habits: [...prev.habits, habit] }));
      void runCloudOp((uid) => upsertCloudHabit(uid, habit));
    },
    [currentWeekStart, runCloudOp, today],
  );

  const updateHabit = useCallback(
    (habitId: string, patch: { name?: string; targetPerWeek?: number; category?: string }) => {
      const target = stateRef.current.habits.find((h) => h.id === habitId);
      if (!target) return;
      const updated: Habit = { ...target, ...patch };
      setState((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === habitId ? updated : h)),
      }));
      void runCloudOp((uid) => upsertCloudHabit(uid, updated));
    },
    [runCloudOp],
  );

  const moveHabit = useCallback(
    (habitId: string, direction: -1 | 1) => {
      const current = stateRef.current.habits;
      const idx = current.findIndex((h) => h.id === habitId);
      const swapIdx = idx + direction;
      if (idx < 0 || swapIdx < 0 || swapIdx >= current.length) return;
      const copy = current.slice();
      const [item] = copy.splice(idx, 1);
      copy.splice(swapIdx, 0, item);
      const reordered = copy.map((h, i) => ({ ...h, sortOrder: i }));
      setState((prev) => ({ ...prev, habits: reordered }));
      void runCloudOp((uid) => upsertCloudHabitsOrder(uid, reordered));
    },
    [runCloudOp],
  );

  const toggleArchiveHabit = useCallback(
    (habitId: string) => {
      const target = stateRef.current.habits.find((h) => h.id === habitId);
      if (!target) return;
      const updated: Habit = {
        ...target,
        archivedAt: target.archivedAt ? null : new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === habitId ? updated : h)),
      }));
      void runCloudOp((uid) => upsertCloudHabit(uid, updated));
    },
    [runCloudOp],
  );

  const deleteHabit = useCallback(
    (habitId: string) => {
      const targetHabit = stateRef.current.habits.find((h) => h.id === habitId);
      if (!targetHabit) return;
      const removedLogs = Object.entries(stateRef.current.habitLogs).filter(
        ([, log]) => log.habitId === habitId,
      );

      setState((prev) => {
        const nextLogs = { ...prev.habitLogs };
        for (const [k, log] of Object.entries(nextLogs)) {
          if (log.habitId === habitId) delete nextLogs[k];
        }
        return {
          ...prev,
          habits: prev.habits.filter((h) => h.id !== habitId),
          habitLogs: nextLogs,
        };
      });

      void runCloudOp((uid) => deleteCloudHabit(uid, habitId));

      showUndo({
        message: `Deleted habit "${targetHabit.name}"`,
        restore: () => {
          setState((prev) => {
            const restoredLogs = { ...prev.habitLogs };
            for (const [k, log] of removedLogs) restoredLogs[k] = log;
            return {
              ...prev,
              habits: [...prev.habits, targetHabit].sort(
                (a, b) => a.sortOrder - b.sortOrder,
              ),
              habitLogs: restoredLogs,
            };
          });
          void runCloudOp(async (uid) => {
            await upsertCloudHabit(uid, targetHabit);
            for (const [, log] of removedLogs) {
              await upsertCloudHabitLog(uid, log);
            }
          });
        },
      });
    },
    [runCloudOp, showUndo],
  );

  const toggleHabitLog = useCallback(
    (habitId: string, dateIso: string) => {
      const cur = stateRef.current;
      const key = habitLogKey(habitId, dateIso);
      const existing = cur.habitLogs[key];
      const isCurrentlyTicked = Boolean(existing?.completed);

      if (cur.settings.strictMode && (dateIso > today || isCurrentlyTicked)) {
        return;
      }

      const nextLog: HabitLog = {
        id: existing?.id ?? createSortableId(),
        habitId,
        logDate: dateIso,
        completed: !isCurrentlyTicked,
        completedAt: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        habitLogs: {
          ...prev.habitLogs,
          [key]: nextLog,
        },
      }));
      void runCloudOp((uid) => upsertCloudHabitLog(uid, nextLog));
    },
    [runCloudOp, today],
  );

  const addTask = useCallback(
    (taskDate: string, title: string, priority: Priority = 'normal') => {
      const dayTasks = stateRef.current.tasks.filter((t) => t.taskDate === taskDate);
      const maxOrder = dayTasks.reduce((m, t) => Math.max(m, t.sortOrder), -1);
      const task: Task = {
        id: createSortableId(),
        taskDate,
        title: title.trim().slice(0, 120),
        completed: false,
        completedAt: null,
        priority,
        sortOrder: maxOrder + 1,
        carriedFromDate: null,
        recurringTemplateId: null,
      };
      setState((prev) => ({ ...prev, tasks: [...prev.tasks, task] }));
      void runCloudOp((uid) => upsertCloudTask(uid, task));
    },
    [runCloudOp],
  );

  const toggleTask = useCallback(
    (taskId: string) => {
      const cur = stateRef.current;
      const target = cur.tasks.find((t) => t.id === taskId);
      if (!target) return;
      if (cur.settings.strictMode && (target.taskDate > today || target.completed)) {
        return;
      }

      const nextTask: Task = {
        ...target,
        completed: !target.completed,
        completedAt: !target.completed ? new Date().toISOString() : null,
      };

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? nextTask : t)),
      }));
      void runCloudOp((uid) => upsertCloudTask(uid, nextTask));
    },
    [runCloudOp, today],
  );

  const updateTask = useCallback(
    (taskId: string, patch: { title?: string; priority?: Priority }) => {
      const target = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!target) return;
      const updated: Task = { ...target, ...patch };
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
      }));
      void runCloudOp((uid) => upsertCloudTask(uid, updated));
    },
    [runCloudOp],
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      const target = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!target) return;

      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
      void runCloudOp((uid) => deleteCloudTask(uid, taskId));

      showUndo({
        message: `Removed "${target.title}"`,
        restore: () => {
          setState((prev) => ({ ...prev, tasks: [...prev.tasks, target] }));
          void runCloudOp((uid) => upsertCloudTask(uid, target));
        },
      });
    },
    [runCloudOp, showUndo],
  );

  const carryTaskToDate = useCallback(
    (taskId: string, targetDate: string) => {
      const target = stateRef.current.tasks.find((t) => t.id === taskId);
      if (!target || target.completed) return;

      const updated: Task = {
        ...target,
        taskDate: targetDate,
        carriedFromDate: target.carriedFromDate ?? target.taskDate,
      };
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
      }));
      void runCloudOp((uid) => upsertCloudTask(uid, updated));
    },
    [runCloudOp],
  );

  const carryUnfinishedFromDay = useCallback(
    (fromDate: string, targetDate: string) => {
      const moved: Task[] = [];
      const nextTasks = stateRef.current.tasks.map((t) => {
        if (t.taskDate === fromDate && !t.completed) {
          const next: Task = {
            ...t,
            taskDate: targetDate,
            carriedFromDate: t.carriedFromDate ?? fromDate,
          };
          moved.push(next);
          return next;
        }
        return t;
      });
      if (moved.length === 0) return;
      setState((prev) => ({ ...prev, tasks: nextTasks }));
      void runCloudOp((uid) => upsertCloudTasks(uid, moved));
    },
    [runCloudOp],
  );

  const rolloverWeekUnfinished = useCallback(
    (weekStart: string): number => {
      const weekDays = getWeekDays(weekStart);
      const daySet = new Set(weekDays);
      const nextWeekStart = addDays(weekStart, 7);
      const moved: Task[] = [];

      const nextTasks = stateRef.current.tasks.map((t) => {
        if (daySet.has(t.taskDate) && !t.completed) {
          const next: Task = {
            ...t,
            taskDate: nextWeekStart,
            carriedFromDate: t.carriedFromDate ?? t.taskDate,
          };
          moved.push(next);
          return next;
        }
        return t;
      });

      if (moved.length > 0) {
        setState((prev) => ({ ...prev, tasks: nextTasks }));
        void runCloudOp((uid) => upsertCloudTasks(uid, moved));
      }
      return moved.length;
    },
    [runCloudOp],
  );

  const addRecurringTemplate = useCallback(
    (title: string, priority: Priority, daysOfWeek: number[]) => {
      const tpl: RecurringTemplate = {
        id: createSortableId(),
        title: title.trim().slice(0, 120),
        priority,
        daysOfWeek,
        isActive: true,
      };
      setState((prev) => ({
        ...prev,
        recurringTemplates: [...prev.recurringTemplates, tpl],
      }));
      void runCloudOp((uid) => upsertCloudRecurringTemplate(uid, tpl));
    },
    [runCloudOp],
  );

  const toggleRecurringTemplate = useCallback(
    (templateId: string) => {
      const target = stateRef.current.recurringTemplates.find((rt) => rt.id === templateId);
      if (!target) return;
      const updated: RecurringTemplate = { ...target, isActive: !target.isActive };
      setState((prev) => ({
        ...prev,
        recurringTemplates: prev.recurringTemplates.map((rt) =>
          rt.id === templateId ? updated : rt,
        ),
      }));
      void runCloudOp((uid) => upsertCloudRecurringTemplate(uid, updated));
    },
    [runCloudOp],
  );

  const deleteRecurringTemplate = useCallback(
    (templateId: string) => {
      setState((prev) => ({
        ...prev,
        recurringTemplates: prev.recurringTemplates.filter((rt) => rt.id !== templateId),
        tasks: prev.tasks.map((t) =>
          t.recurringTemplateId === templateId ? { ...t, recurringTemplateId: null } : t,
        ),
      }));
      void runCloudOp((uid) => deleteCloudRecurringTemplate(uid, templateId));
    },
    [runCloudOp],
  );

  const populateRecurringForWeek = useCallback(
    (weekStart: string): number => {
      const cur = stateRef.current;
      const weekDays = getWeekDays(weekStart);
      const activeTemplates = cur.recurringTemplates.filter((rt) => rt.isActive);
      const existingKeys = new Set(
        cur.tasks
          .filter((t) => t.recurringTemplateId)
          .map((t) => `${t.recurringTemplateId}::${t.taskDate}`),
      );

      const created: Task[] = [];
      for (const date of weekDays) {
        const dow = parseIsoDate(date).getDay();
        const existingCount = cur.tasks.filter((t) => t.taskDate === date).length;
        let offset = 0;

        for (const tpl of activeTemplates) {
          if (!tpl.daysOfWeek.includes(dow)) continue;
          const k = `${tpl.id}::${date}`;
          if (existingKeys.has(k)) continue;
          existingKeys.add(k);
          created.push({
            id: createSortableId(),
            taskDate: date,
            title: tpl.title,
            completed: false,
            completedAt: null,
            priority: tpl.priority,
            sortOrder: existingCount + offset,
            carriedFromDate: null,
            recurringTemplateId: tpl.id,
          });
          offset += 1;
        }
      }

      if (created.length > 0) {
        setState((prev) => ({ ...prev, tasks: [...prev.tasks, ...created] }));
        void runCloudOp((uid) => upsertCloudTasks(uid, created));
      }
      return created.length;
    },
    [runCloudOp],
  );

  const replaceState = useCallback(
    (next: PlannerState) => {
      setState(next);
      if (userRef.current) {
        void runCloudOp((uid) => pushLocalStateToCloud(uid, next));
      }
    },
    [runCloudOp],
  );

  const importLegacyFromLocalStorage = useCallback((): boolean => {
    try {
      const raw = localStorage.getItem('planner-bw-v3');
      if (!raw) return false;
      const converted = convertLegacyState(JSON.parse(raw));
      replaceState(converted);
      return true;
    } catch {
      return false;
    }
  }, [replaceState]);

  const loadDemoData = useCallback(() => {
    const demo = createDemoState();
    const next: PlannerState = { ...demo, settings: stateRef.current.settings };
    setState(next);
    if (userRef.current) {
      void runCloudOp((uid) => pushLocalStateToCloud(uid, next));
    }
    setCurrentWeekStart(getWeekStart(todayIso(), stateRef.current.settings.weekStartsOn));
  }, [runCloudOp]);

  const syncNow = useCallback(async () => {
    const activeUser = userRef.current;
    if (!activeUser) return;
    const cloud = await fetchCloudState(activeUser.id);
    setState(cloud);
    setSyncStatus('synced');
  }, []);

  const uploadLocalToCloud = useCallback(async () => {
    const activeUser = userRef.current;
    if (!activeUser) return;
    setSyncStatus('syncing');
    await pushLocalStateToCloud(activeUser.id, stateRef.current);
    setSyncStatus('synced');
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    userRef.current = null;
    setSyncStatus('local');
  }, []);

  return {
    state,
    fontMode,
    setFontMode,
    today,
    currentWeekStart,
    setCurrentWeekStart,
    monthCursor,
    setMonthCursor,
    user,
    syncStatus,
    undo,
    dismissUndo: () => setUndo(null),
    updateSettings,
    getWeekMeta,
    updateWeekMeta,
    shiftWeekStartDate,
    addHabit,
    updateHabit,
    moveHabit,
    toggleArchiveHabit,
    deleteHabit,
    toggleHabitLog,
    addTask,
    toggleTask,
    updateTask,
    deleteTask,
    carryTaskToDate,
    carryUnfinishedFromDay,
    rolloverWeekUnfinished,
    addRecurringTemplate,
    toggleRecurringTemplate,
    deleteRecurringTemplate,
    populateRecurringForWeek,
    replaceState,
    importLegacyFromLocalStorage,
    loadDemoData,
    syncNow,
    uploadLocalToCloud,
    signOut,
  };
}
