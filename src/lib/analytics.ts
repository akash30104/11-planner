import type { Habit, HabitLog, PlannerState, Task } from '../types/planner';
import { addDays, getWeekDays, getWeekStart, parseIsoDate, toIsoDate } from './dates';
import { habitLogKey } from './ids';

export interface DayStats {
  date: string;
  habitTotal: number;
  habitCompleted: number;
  taskTotal: number;
  taskCompleted: number;
  total: number;
  completed: number;
  percent: number;
}

export interface WeekStats {
  weekStart: string;
  total: number;
  completed: number;
  percent: number;
}

export interface HabitStreak {
  habit: Habit;
  current: number;
  best: number;
}

export function isHabitVisibleInWeek(habit: Habit, weekStart: string): boolean {
  if (!habit.archivedAt) return true;
  const archivedDate = habit.archivedAt.slice(0, 10);
  return archivedDate >= weekStart;
}

export function isHabitActiveOnDate(habit: Habit, dateIso: string): boolean {
  if (habit.createdOn && dateIso < habit.createdOn) {
    // Allow historical display if user explicitly ticked a past date before createdOn
    return false;
  }
  if (habit.archivedAt && dateIso > habit.archivedAt.slice(0, 10)) {
    return false;
  }
  return true;
}

export function indexTasksByDate(tasks: Task[]): Map<string, Task[]> {
  const map = new Map<string, Task[]>();
  for (const task of tasks) {
    const list = map.get(task.taskDate);
    if (list) {
      list.push(task);
    } else {
      map.set(task.taskDate, [task]);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  return map;
}

export function isHabitTicked(
  habitLogs: Record<string, HabitLog>,
  habitId: string,
  dateIso: string,
): boolean {
  return Boolean(habitLogs[habitLogKey(habitId, dateIso)]?.completed);
}

export function getDayStats(
  state: PlannerState,
  dateIso: string,
  tasksByDate?: Map<string, Task[]>,
): DayStats {
  const dayTasks = tasksByDate ? tasksByDate.get(dateIso) ?? [] : state.tasks.filter((t) => t.taskDate === dateIso);
  let habitTotal = 0;
  let habitCompleted = 0;

  for (const habit of state.habits) {
    const ticked = isHabitTicked(state.habitLogs, habit.id, dateIso);
    const active = !habit.archivedAt || dateIso <= habit.archivedAt.slice(0, 10);
    // Count if active on that date (createdOn <= dateIso) OR already ticked historically
    const started = !habit.createdOn || dateIso >= habit.createdOn;
    if ((active && started) || ticked) {
      habitTotal += 1;
      if (ticked) habitCompleted += 1;
    }
  }

  const taskTotal = dayTasks.length;
  const taskCompleted = dayTasks.filter((t) => t.completed).length;
  const total = habitTotal + taskTotal;
  const completed = habitCompleted + taskCompleted;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    date: dateIso,
    habitTotal,
    habitCompleted,
    taskTotal,
    taskCompleted,
    total,
    completed,
    percent,
  };
}

export function getWeekStats(
  state: PlannerState,
  weekStart: string,
  todayIso: string,
  elapsedOnly: boolean,
  tasksByDate?: Map<string, Task[]>,
): WeekStats | null {
  const days = getWeekDays(weekStart);
  let total = 0;
  let completed = 0;
  const hasExplicitWeekMeta = Boolean(state.weeks[weekStart]);
  let hasAnyTasks = false;

  for (const day of days) {
    if (elapsedOnly && day > todayIso) continue;
    const dayTasks = tasksByDate ? tasksByDate.get(day) ?? [] : state.tasks.filter((t) => t.taskDate === day);
    if (dayTasks.length > 0) hasAnyTasks = true;
    const stats = getDayStats(state, day, tasksByDate);
    total += stats.total;
    completed += stats.completed;
  }

  // Avoid counting completely unvisited distant empty weeks unless they have data/logs/meta
  const hasAnyHabitTicks = days.some((d) =>
    state.habits.some((h) => isHabitTicked(state.habitLogs, h.id, d)),
  );
  if (total === 0 || (!hasExplicitWeekMeta && !hasAnyTasks && !hasAnyHabitTicks)) {
    return null;
  }

  return {
    weekStart,
    total,
    completed,
    percent: Math.round((completed / total) * 100),
  };
}

export function computeHabitStreaks(state: PlannerState, todayIso: string): HabitStreak[] {
  const allDates = new Set<string>();
  for (const key of Object.keys(state.habitLogs)) {
    const log = state.habitLogs[key];
    if (log.completed && log.logDate <= todayIso) {
      allDates.add(log.logDate);
    }
  }
  const sortedDates = Array.from(allDates).sort();

  return state.habits.map((habit) => {
    let current = 0;
    let cursor = todayIso;
    if (!isHabitTicked(state.habitLogs, habit.id, cursor)) {
      cursor = addDays(cursor, -1);
    }
    while (isHabitTicked(state.habitLogs, habit.id, cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }

    let best = 0;
    let run = 0;
    let prevDate: string | null = null;

    for (const d of sortedDates) {
      if (!isHabitTicked(state.habitLogs, habit.id, d)) continue;
      if (prevDate && addDays(prevDate, 1) === d) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > best) best = run;
      prevDate = d;
    }

    return { habit, current, best };
  });
}

export interface BestWorstSummary {
  strongest: { label: string; percent: number } | null;
  weakest: { label: string; percent: number } | null;
  mostSkipped: { name: string; missed: number; trackedDays: number } | null;
  mostConsistent: { name: string; done: number; trackedDays: number } | null;
}

export function computeBestAndWorst(
  state: PlannerState,
  weekStart: string,
  todayIso: string,
  tasksByDate?: Map<string, Task[]>,
): BestWorstSummary {
  const weekDays = getWeekDays(weekStart);
  const elapsedDays = weekDays.filter((d) => d <= todayIso);

  const dayScores: { label: string; percent: number }[] = [];
  for (const day of elapsedDays) {
    const s = getDayStats(state, day, tasksByDate);
    if (s.total > 0) {
      const label = parseIsoDate(day).toLocaleDateString('en-GB', { weekday: 'long' });
      dayScores.push({ label, percent: s.percent });
    }
  }

  let strongest: { label: string; percent: number } | null = null;
  let weakest: { label: string; percent: number } | null = null;

  if (dayScores.length > 0) {
    strongest = dayScores[0];
    weakest = dayScores[0];
    for (const item of dayScores) {
      if (item.percent > strongest.percent) strongest = item;
      if (item.percent < weakest.percent) weakest = item;
    }
  }

  let mostSkipped: { name: string; missed: number; trackedDays: number } | null = null;
  let mostConsistent: { name: string; done: number; trackedDays: number } | null = null;

  const visibleHabits = state.habits.filter((h) => isHabitVisibleInWeek(h, weekStart));
  for (const habit of visibleHabits) {
    let missed = 0;
    let done = 0;
    let trackedDays = 0;

    for (const day of elapsedDays) {
      const started = !habit.createdOn || day >= habit.createdOn;
      const ticked = isHabitTicked(state.habitLogs, habit.id, day);
      if (!started && !ticked) continue;
      trackedDays += 1;
      if (ticked) done += 1;
      else missed += 1;
    }

    if (trackedDays > 0) {
      if (missed > 0 && (!mostSkipped || missed > mostSkipped.missed)) {
        mostSkipped = { name: habit.name, missed, trackedDays };
      }
      if (!mostConsistent || done > mostConsistent.done) {
        mostConsistent = { name: habit.name, done, trackedDays };
      }
    }
  }

  return { strongest, weakest, mostSkipped, mostConsistent };
}

export interface WeekTrendPoint {
  weekStart: string;
  label: string;
  percent: number;
}

export function computeWeeklyTrend(
  state: PlannerState,
  todayIso: string,
  limit = 8,
): { points: WeekTrendPoint[]; deltaFromEarlierAvg: number | null } {
  const weekStarts = new Set<string>(Object.keys(state.weeks));
  const wso = state.settings.weekStartsOn;

  for (const task of state.tasks) {
    weekStarts.add(getWeekStart(task.taskDate, wso));
  }
  for (const log of Object.values(state.habitLogs)) {
    if (log.completed) {
      weekStarts.add(getWeekStart(log.logDate, wso));
    }
  }

  const tasksByDate = indexTasksByDate(state.tasks);
  const sorted = Array.from(weekStarts).sort();
  const points: WeekTrendPoint[] = [];

  for (const ws of sorted) {
    if (ws > todayIso) continue;
    const stats = getWeekStats(state, ws, todayIso, true, tasksByDate);
    if (stats) {
      points.push({
        weekStart: ws,
        label: `${ws.slice(8)}.${ws.slice(5, 7)}`,
        percent: stats.percent,
      });
    }
  }

  const sliced = points.slice(-limit);
  if (sliced.length < 2) {
    return { points: sliced, deltaFromEarlierAvg: null };
  }

  const latest = sliced[sliced.length - 1].percent;
  const earlierAvg =
    sliced.slice(0, -1).reduce((sum, p) => sum + p.percent, 0) / (sliced.length - 1);

  return {
    points: sliced,
    deltaFromEarlierAvg: Math.round(latest - earlierAvg),
  };
}

export interface MonthCell {
  date: string;
  dayNumber: number;
  inMonth: boolean;
  percent: number | null;
  total: number;
}

export interface MonthOverviewData {
  rows: { cells: MonthCell[]; weekAverage: number | null }[];
  monthAverage: number | null;
  trackedDays: number;
}

export function computeMonthOverview(
  state: PlannerState,
  year: number,
  monthIndex: number,
  todayIso: string,
): MonthOverviewData {
  const firstDay = new Date(year, monthIndex, 1);
  const wso = state.settings.weekStartsOn;
  const lead = (firstDay.getDay() - wso + 7) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const rowCount = Math.ceil((lead + daysInMonth) / 7);
  const tasksByDate = indexTasksByDate(state.tasks);

  const rows: { cells: MonthCell[]; weekAverage: number | null }[] = [];
  let monthSum = 0;
  let trackedDays = 0;

  for (let r = 0; r < rowCount; r += 1) {
    const cells: MonthCell[] = [];
    let rowSum = 0;
    let rowCountTracked = 0;

    for (let c = 0; c < 7; c += 1) {
      const dt = new Date(year, monthIndex, 1 - lead + r * 7 + c);
      const iso = toIsoDate(dt);
      const inMonth = dt.getMonth() === monthIndex;

      if (!inMonth) {
        cells.push({ date: iso, dayNumber: dt.getDate(), inMonth: false, percent: null, total: 0 });
        continue;
      }

      if (iso <= todayIso) {
        const stats = getDayStats(state, iso, tasksByDate);
        const dayTasks = tasksByDate.get(iso) ?? [];
        const hasLog = state.habits.some((h) => isHabitTicked(state.habitLogs, h.id, iso));
        const hasExplicitData = dayTasks.length > 0 || hasLog || Boolean(state.weeks[getWeekStart(iso, wso)]);

        if (stats.total > 0 && hasExplicitData) {
          rowSum += stats.percent;
          rowCountTracked += 1;
          monthSum += stats.percent;
          trackedDays += 1;
          cells.push({
            date: iso,
            dayNumber: dt.getDate(),
            inMonth: true,
            percent: stats.percent,
            total: stats.total,
          });
          continue;
        }
      }

      cells.push({
        date: iso,
        dayNumber: dt.getDate(),
        inMonth: true,
        percent: null,
        total: 0,
      });
    }

    rows.push({
      cells,
      weekAverage: rowCountTracked > 0 ? Math.round(rowSum / rowCountTracked) : null,
    });
  }

  return {
    rows,
    monthAverage: trackedDays > 0 ? Math.round(monthSum / trackedDays) : null,
    trackedDays,
  };
}
