import { describe, expect, it } from 'vitest';
import {
  computeBestAndWorst,
  computeHabitStreaks,
  computeMonthOverview,
  computeWeeklyTrend,
  getDayStats,
} from '../lib/analytics';
import { addDays, formatDisplayDate, getWeekDays, getWeekStart } from '../lib/dates';
import {
  convertLegacyState,
  createEmptyState,
  exportStateAsCsv,
  exportStateAsJson,
  importAnyJson,
} from '../lib/storage';

describe('date utilities', () => {
  it('computes Monday and Sunday week starts cleanly', () => {
    // 2026-11-27 is a Friday
    expect(getWeekStart('2026-11-27', 1)).toBe('2026-11-23');
    expect(getWeekStart('2026-11-27', 0)).toBe('2026-11-22');
    expect(getWeekDays('2026-11-23')).toHaveLength(7);
    expect(addDays('2026-11-23', 6)).toBe('2026-11-29');
    expect(formatDisplayDate('2026-11-27')).toBe('27.11.2026');
  });
});

describe('analytics & archived habit preservation', () => {
  it('calculates current/best streaks and preserves archived habit history', () => {
    const state = createEmptyState();
    state.habits = [
      {
        id: 'h1',
        name: 'Read 20 pages',
        targetPerWeek: 7,
        category: 'Growth',
        sortOrder: 0,
        createdOn: '2026-11-20',
        archivedAt: '2026-11-25T12:00:00Z',
      },
    ];

    ['2026-11-20', '2026-11-21', '2026-11-23', '2026-11-24', '2026-11-25'].forEach((d) => {
      state.habitLogs[`h1::${d}`] = {
        id: `log-${d}`,
        habitId: 'h1',
        logDate: d,
        completed: true,
        completedAt: `${d}T08:00:00Z`,
      };
    });

    const streaks = computeHabitStreaks(state, '2026-11-25');
    expect(streaks[0].current).toBe(3);
    expect(streaks[0].best).toBe(3);

    // On 2026-11-26 (after archive), archived habit is excluded from denominator
    const postArchiveDay = getDayStats(state, '2026-11-26');
    expect(postArchiveDay.habitTotal).toBe(0);

    // On 2026-11-25 (archived day itself), history remains intact
    const archiveDay = getDayStats(state, '2026-11-25');
    expect(archiveDay.habitTotal).toBe(1);
    expect(archiveDay.habitCompleted).toBe(1);
  });

  it('computes best/worst, weekly trend, and month overview', () => {
    const state = createEmptyState();
    state.habits = [
      {
        id: 'h1',
        name: 'Walk',
        targetPerWeek: 7,
        category: '',
        sortOrder: 0,
        createdOn: '2026-11-16',
        archivedAt: null,
      },
    ];
    state.habitLogs['h1::2026-11-16'] = {
      id: 'l1',
      habitId: 'h1',
      logDate: '2026-11-16',
      completed: true,
      completedAt: '2026-11-16T08:00:00Z',
    };
    state.habitLogs['h1::2026-11-23'] = {
      id: 'l2',
      habitId: 'h1',
      logDate: '2026-11-23',
      completed: true,
      completedAt: '2026-11-23T08:00:00Z',
    };
    state.tasks = [
      {
        id: 't1',
        taskDate: '2026-11-23',
        title: 'Ship build',
        completed: true,
        completedAt: '2026-11-23T10:00:00Z',
        priority: 'high',
        sortOrder: 0,
        carriedFromDate: null,
        recurringTemplateId: null,
      },
      {
        id: 't2',
        taskDate: '2026-11-24',
        title: 'Write tests',
        completed: false,
        completedAt: null,
        priority: 'normal',
        sortOrder: 0,
        carriedFromDate: null,
        recurringTemplateId: null,
      },
    ];

    const bw = computeBestAndWorst(state, '2026-11-23', '2026-11-27');
    expect(bw.strongest?.percent).toBe(100);
    expect(bw.weakest?.percent).toBe(0);

    const trend = computeWeeklyTrend(state, '2026-11-27');
    expect(trend.points).toHaveLength(2);

    const month = computeMonthOverview(state, 2026, 10, '2026-11-27');
    expect(month.trackedDays).toBeGreaterThan(0);
    expect(month.monthAverage).not.toBeNull();
  });
});

describe('legacy prototype conversion & export/import', () => {
  it('converts planner-bw-v3 format and roundtrips JSON/CSV', () => {
    const legacy = {
      habits: [{ id: 'h1', name: 'Stretch' }],
      weeks: {
        '2026-11-23': {
          f: 'Ship 11 Planner',
          r: 'Coffee',
          a: 'Steady progress',
          h: { h1: [1, 0, 1, 0, 0, 0, 0] },
          t: [[{ t: 'Design schema', d: 1 }], [], [], [], [], [], []],
        },
      },
    };

    const converted = convertLegacyState(legacy);
    expect(converted.habits).toHaveLength(1);
    expect(converted.habitLogs['h1::2026-11-23']?.completed).toBe(true);
    expect(converted.habitLogs['h1::2026-11-25']?.completed).toBe(true);
    expect(converted.tasks[0].title).toBe('Design schema');
    expect(converted.tasks[0].completed).toBe(true);

    const roundtrip = importAnyJson(exportStateAsJson(converted));
    expect(roundtrip.weeks['2026-11-23'].focus).toBe('Ship 11 Planner');

    const csv = exportStateAsCsv(converted);
    expect(csv).toContain('habit,2026-11-23,Stretch,true');
    expect(csv).toContain('task,2026-11-23,Design schema,true');
  });
});
