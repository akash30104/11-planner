import type {
  Habit,
  HabitLog,
  PlannerSettings,
  PlannerState,
  Priority,
  RecurringTemplate,
  Task,
  ThemeMode,
  WeekMeta,
} from '../types/planner';
import { habitLogKey } from './ids';
import { defaultSettings } from './storage';
import { supabase } from './supabaseClient';

interface DbSettingsRow {
  user_id: string;
  display_name: string;
  strict_mode: boolean;
  week_starts_on: number;
  theme: string;
}

interface DbHabitRow {
  id: string;
  user_id: string;
  name: string;
  target_per_week: number;
  category: string;
  sort_order: number;
  created_on: string;
  archived_at: string | null;
}

interface DbHabitLogRow {
  id: string;
  user_id: string;
  habit_id: string;
  log_date: string;
  completed: boolean;
  completed_at: string;
}

interface DbWeekRow {
  id: string;
  user_id: string;
  week_start: string;
  focus: string;
  reward: string;
  affirmation: string;
  reflection: string;
}

interface DbRecurringRow {
  id: string;
  user_id: string;
  title: string;
  priority: string;
  days_of_week: number[];
  is_active: boolean;
}

interface DbTaskRow {
  id: string;
  user_id: string;
  task_date: string;
  title: string;
  completed: boolean;
  completed_at: string | null;
  priority: string;
  sort_order: number;
  carried_from_date: string | null;
  recurring_template_id: string | null;
}

function asPriority(p: string): Priority {
  return p === 'high' || p === 'low' ? p : 'normal';
}

function asTheme(t: string): ThemeMode {
  return t === 'dark' ? 'dark' : 'light';
}

export async function fetchCloudState(userId: string): Promise<PlannerState> {
  if (!supabase) throw new Error('Supabase client is not configured');

  const [settingsRes, habitsRes, logsRes, weeksRes, recurringRes, tasksRes] = await Promise.all([
    supabase.from('planner_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('habits').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
    supabase.from('habit_logs').select('*').eq('user_id', userId),
    supabase.from('weeks').select('*').eq('user_id', userId),
    supabase.from('recurring_task_templates').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    supabase.from('tasks').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
  ]);

  const errors = [
    settingsRes.error,
    habitsRes.error,
    logsRes.error,
    weeksRes.error,
    recurringRes.error,
    tasksRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    throw errors[0]!;
  }

  const settingsRow = settingsRes.data as DbSettingsRow | null;
  const settings: PlannerSettings = settingsRow
    ? {
        displayName: settingsRow.display_name ?? '',
        strictMode: Boolean(settingsRow.strict_mode),
        weekStartsOn:
          typeof settingsRow.week_starts_on === 'number' ? settingsRow.week_starts_on : 1,
        theme: asTheme(settingsRow.theme),
      }
    : defaultSettings();

  const habits: Habit[] = ((habitsRes.data ?? []) as DbHabitRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    targetPerWeek: row.target_per_week,
    category: row.category,
    sortOrder: row.sort_order,
    createdOn: row.created_on,
    archivedAt: row.archived_at,
  }));

  const habitLogs: Record<string, HabitLog> = {};
  for (const row of (logsRes.data ?? []) as DbHabitLogRow[]) {
    habitLogs[habitLogKey(row.habit_id, row.log_date)] = {
      id: row.id,
      habitId: row.habit_id,
      logDate: row.log_date,
      completed: row.completed,
      completedAt: row.completed_at,
    };
  }

  const weeks: Record<string, WeekMeta> = {};
  for (const row of (weeksRes.data ?? []) as DbWeekRow[]) {
    weeks[row.week_start] = {
      id: row.id,
      weekStart: row.week_start,
      focus: row.focus,
      reward: row.reward,
      affirmation: row.affirmation,
      reflection: row.reflection,
    };
  }

  const recurringTemplates: RecurringTemplate[] = (
    (recurringRes.data ?? []) as DbRecurringRow[]
  ).map((row) => ({
    id: row.id,
    title: row.title,
    priority: asPriority(row.priority),
    daysOfWeek: row.days_of_week ?? [1, 2, 3, 4, 5],
    isActive: row.is_active,
  }));

  const tasks: Task[] = ((tasksRes.data ?? []) as DbTaskRow[]).map((row) => ({
    id: row.id,
    taskDate: row.task_date,
    title: row.title,
    completed: row.completed,
    completedAt: row.completed_at,
    priority: asPriority(row.priority),
    sortOrder: row.sort_order,
    carriedFromDate: row.carried_from_date,
    recurringTemplateId: row.recurring_template_id,
  }));

  return {
    settings,
    habits,
    habitLogs,
    weeks,
    tasks,
    recurringTemplates,
  };
}

export async function upsertCloudSettings(userId: string, settings: PlannerSettings): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('planner_settings').upsert(
    {
      user_id: userId,
      display_name: settings.displayName,
      strict_mode: settings.strictMode,
      week_starts_on: settings.weekStartsOn,
      theme: settings.theme,
    },
    { onConflict: 'user_id' },
  );
  if (error) throw error;
}

export async function upsertCloudWeekMeta(userId: string, week: WeekMeta): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('weeks').upsert(
    {
      id: week.id,
      user_id: userId,
      week_start: week.weekStart,
      focus: week.focus,
      reward: week.reward,
      affirmation: week.affirmation,
      reflection: week.reflection,
    },
    { onConflict: 'user_id,week_start' },
  );
  if (error) throw error;
}

export async function upsertCloudHabit(userId: string, habit: Habit): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('habits').upsert(
    {
      id: habit.id,
      user_id: userId,
      name: habit.name,
      target_per_week: habit.targetPerWeek,
      category: habit.category,
      sort_order: habit.sortOrder,
      created_on: habit.createdOn,
      archived_at: habit.archivedAt,
    },
    { onConflict: 'id' },
  );
  if (error) throw error;
}

export async function upsertCloudHabitsOrder(userId: string, habits: Habit[]): Promise<void> {
  if (!supabase || habits.length === 0) return;
  const rows = habits.map((h) => ({
    id: h.id,
    user_id: userId,
    name: h.name,
    target_per_week: h.targetPerWeek,
    category: h.category,
    sort_order: h.sortOrder,
    created_on: h.createdOn,
    archived_at: h.archivedAt,
  }));
  const { error } = await supabase.from('habits').upsert(rows, { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteCloudHabit(userId: string, habitId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('habits').delete().eq('user_id', userId).eq('id', habitId);
  if (error) throw error;
}

export async function upsertCloudHabitLog(userId: string, log: HabitLog): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('habit_logs').upsert(
    {
      id: log.id,
      user_id: userId,
      habit_id: log.habitId,
      log_date: log.logDate,
      completed: log.completed,
      completed_at: log.completedAt,
    },
    { onConflict: 'habit_id,log_date' },
  );
  if (error) throw error;
}

export async function upsertCloudTask(userId: string, task: Task): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('tasks').upsert(
    {
      id: task.id,
      user_id: userId,
      task_date: task.taskDate,
      title: task.title,
      completed: task.completed,
      completed_at: task.completedAt,
      priority: task.priority,
      sort_order: task.sortOrder,
      carried_from_date: task.carriedFromDate,
      recurring_template_id: task.recurringTemplateId,
    },
    { onConflict: 'id' },
  );
  if (error) throw error;
}

export async function upsertCloudTasks(userId: string, tasks: Task[]): Promise<void> {
  if (!supabase || tasks.length === 0) return;
  const rows = tasks.map((task) => ({
    id: task.id,
    user_id: userId,
    task_date: task.taskDate,
    title: task.title,
    completed: task.completed,
    completed_at: task.completedAt,
    priority: task.priority,
    sort_order: task.sortOrder,
    carried_from_date: task.carriedFromDate,
    recurring_template_id: task.recurringTemplateId,
  }));
  const { error } = await supabase.from('tasks').upsert(rows, { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteCloudTask(userId: string, taskId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('tasks').delete().eq('user_id', userId).eq('id', taskId);
  if (error) throw error;
}

export async function upsertCloudRecurringTemplate(
  userId: string,
  tpl: RecurringTemplate,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('recurring_task_templates').upsert(
    {
      id: tpl.id,
      user_id: userId,
      title: tpl.title,
      priority: tpl.priority,
      days_of_week: tpl.daysOfWeek,
      is_active: tpl.isActive,
    },
    { onConflict: 'id' },
  );
  if (error) throw error;
}

export async function deleteCloudRecurringTemplate(
  userId: string,
  templateId: string,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('recurring_task_templates')
    .delete()
    .eq('user_id', userId)
    .eq('id', templateId);
  if (error) throw error;
}

export async function pushLocalStateToCloud(userId: string, state: PlannerState): Promise<void> {
  if (!supabase) return;

  await upsertCloudSettings(userId, state.settings);

  if (state.habits.length > 0) {
    await upsertCloudHabitsOrder(userId, state.habits);
  }

  const logs = Object.values(state.habitLogs);
  if (logs.length > 0) {
    const { error } = await supabase.from('habit_logs').upsert(
      logs.map((l) => ({
        id: l.id,
        user_id: userId,
        habit_id: l.habitId,
        log_date: l.logDate,
        completed: l.completed,
        completed_at: l.completedAt,
      })),
      { onConflict: 'habit_id,log_date' },
    );
    if (error) throw error;
  }

  const weeks = Object.values(state.weeks);
  if (weeks.length > 0) {
    const { error } = await supabase.from('weeks').upsert(
      weeks.map((w) => ({
        id: w.id,
        user_id: userId,
        week_start: w.weekStart,
        focus: w.focus,
        reward: w.reward,
        affirmation: w.affirmation,
        reflection: w.reflection,
      })),
      { onConflict: 'user_id,week_start' },
    );
    if (error) throw error;
  }

  if (state.recurringTemplates.length > 0) {
    const { error } = await supabase.from('recurring_task_templates').upsert(
      state.recurringTemplates.map((rt) => ({
        id: rt.id,
        user_id: userId,
        title: rt.title,
        priority: rt.priority,
        days_of_week: rt.daysOfWeek,
        is_active: rt.isActive,
      })),
      { onConflict: 'id' },
    );
    if (error) throw error;
  }

  if (state.tasks.length > 0) {
    await upsertCloudTasks(userId, state.tasks);
  }
}
