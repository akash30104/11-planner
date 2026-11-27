import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  computeBestAndWorst,
  computeHabitStreaks,
  computeMonthOverview,
  computeWeeklyTrend,
  getWeekStats,
} from '../lib/analytics';
import {
  addDays,
  formatDisplayDate,
  getMonthLabel,
  getOrderedWeekdayHeaders,
  getWeekStart,
} from '../lib/dates';
import type { PlannerState, Task } from '../types/planner';
import { TrendLineChart } from './TrendLineChart';

interface AnalysisPanelProps {
  state: PlannerState;
  weekStart: string;
  today: string;
  tasksByDate: Map<string, Task[]>;
  monthCursor: { year: number; month: number };
  onChangeMonth: (delta: -1 | 1) => void;
  onJumpToWeek: (weekStart: string) => void;
}

export function AnalysisPanel({
  state,
  weekStart,
  today,
  tasksByDate,
  monthCursor,
  onChangeMonth,
  onJumpToWeek,
}: AnalysisPanelProps) {
  const streaks = computeHabitStreaks(state, today);
  const bw = computeBestAndWorst(state, weekStart, today, tasksByDate);
  const currentWeek = getWeekStats(state, weekStart, today, true, tasksByDate);
  const prevWeek = getWeekStats(state, addDays(weekStart, -7), today, false, tasksByDate);
  const trend = computeWeeklyTrend(state, today, 8);
  const monthData = computeMonthOverview(
    state,
    monthCursor.year,
    monthCursor.month,
    today,
  );
  const weekdayHeaders = getOrderedWeekdayHeaders(state.settings.weekStartsOn);

  return (
    <section className="card" aria-label="Analysis">
      <div className="hdr hdr-center">Analysis</div>
      <div className="ana-grid">
        {/* 1. Streaks */}
        <div className="blk">
          <div className="lbl">Streaks</div>
          <div className="blk-in scroll">
            {streaks.length === 0 ? (
              <p className="empty-state">Add a habit to see streaks.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Habit</th>
                    <th>Now</th>
                    <th>Best</th>
                  </tr>
                </thead>
                <tbody>
                  {streaks.map(({ habit, current, best }) => (
                    <tr key={habit.id}>
                      <td>
                        {habit.name}
                        {habit.archivedAt ? ' (archived)' : ''}
                      </td>
                      <td>
                        <b>{current}</b> d
                      </td>
                      <td>{best} d</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* 2. Best and worst */}
        <div className="blk">
          <div className="lbl">Best and worst (this week so far)</div>
          <div className="blk-in">
            {!bw.strongest || !bw.weakest ? (
              <p className="empty-state">No days to compare yet.</p>
            ) : (
              <>
                <div className="ln">
                  <span>Strongest day</span>
                  <b>
                    {bw.strongest.label} · {bw.strongest.percent}%
                  </b>
                </div>
                <div className="ln">
                  <span>Weakest day</span>
                  <b>
                    {bw.weakest.label} · {bw.weakest.percent}%
                  </b>
                </div>
                <div className="ln">
                  <span>Habit skipped most</span>
                  <b>
                    {bw.mostSkipped
                      ? `${bw.mostSkipped.name} · missed ${bw.mostSkipped.missed} of ${bw.mostSkipped.trackedDays} days`
                      : 'None, every habit done'}
                  </b>
                </div>
                {bw.mostConsistent && (
                  <div className="ln">
                    <span>Most consistent</span>
                    <b>
                      {bw.mostConsistent.name} · {bw.mostConsistent.done}/{bw.mostConsistent.trackedDays} days
                    </b>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* 3. This week vs last week */}
        <div className="blk">
          <div className="lbl">This week vs last week</div>
          <div className="blk-in">
            {!prevWeek ? (
              <p className="empty-state">
                No data for the previous week yet. Use “Previous week” to fill it in.
              </p>
            ) : (
              <>
                <div className="ln">
                  <span>This week (so far)</span>
                  <b>{currentWeek ? `${currentWeek.percent}%` : '–'}</b>
                </div>
                <div className="ln">
                  <span>Last week</span>
                  <b>{prevWeek.percent}%</b>
                </div>
                {currentWeek && (
                  <div className="ln">
                    <span>Change</span>
                    <b
                      className={`big ${currentWeek.percent >= prevWeek.percent ? 'up' : 'dn'}`}
                    >
                      {currentWeek.percent >= prevWeek.percent ? '+' : ''}
                      {currentWeek.percent - prevWeek.percent} points
                    </b>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* 4. Trend by week */}
        <div className="blk">
          <div className="lbl">Trend by week</div>
          <div className="blk-in">
            <TrendLineChart
              points={trend.points}
              deltaFromEarlierAvg={trend.deltaFromEarlierAvg}
            />
          </div>
        </div>

        {/* 5. Month overview */}
        <div className="blk wide">
          <div className="lbl">Month overview (click any day to open its week)</div>
          <div className="blk-in">
            <div className="mn-bar">
              <button
                type="button"
                onClick={() => onChangeMonth(-1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={16} />
              </button>
              <b>{getMonthLabel(monthCursor.year, monthCursor.month)}</b>
              <button
                type="button"
                onClick={() => onChangeMonth(1)}
                aria-label="Next month"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="cal-grid">
              {weekdayHeaders.map((w) => (
                <div key={w} className="cal-head">
                  {w}
                </div>
              ))}
              <div className="cal-head">Week</div>

              {monthData.rows.map((row, rowIdx) => (
                <div key={rowIdx} style={{ display: 'contents' }}>
                  {row.cells.map((cell) => {
                    if (!cell.inMonth) {
                      return <div key={cell.date} className="cal-cell empty" />;
                    }

                    const hasData = cell.percent !== null;
                    const opacity = hasData
                      ? (0.14 + (0.86 * (cell.percent ?? 0)) / 100).toFixed(2)
                      : undefined;
                    const isDarkCell = hasData && (cell.percent ?? 0) >= 55;
                    const style = hasData
                      ? {
                          background:
                            state.settings.theme === 'dark'
                              ? `rgba(243, 244, 248, ${opacity})`
                              : `rgba(27, 30, 41, ${opacity})`,
                          color: isDarkCell ? 'var(--surface)' : 'var(--ink)',
                        }
                      : undefined;

                    return (
                      <button
                        key={cell.date}
                        type="button"
                        className={`cal-cell btn-cell${cell.date === today ? ' today-cell' : ''}`}
                        style={style}
                        title={
                          hasData
                            ? `${formatDisplayDate(cell.date)}: ${cell.percent}%`
                            : formatDisplayDate(cell.date)
                        }
                        onClick={() =>
                          onJumpToWeek(
                            getWeekStart(cell.date, state.settings.weekStartsOn),
                          )
                        }
                      >
                        <span>
                          {cell.dayNumber}
                          {hasData && <small>{cell.percent}%</small>}
                        </span>
                      </button>
                    );
                  })}
                  <div className="cal-cell">
                    {row.weekAverage !== null ? `${row.weekAverage}%` : '–'}
                  </div>
                </div>
              ))}
            </div>

            <div className="ln" style={{ marginTop: 10 }}>
              <span>Month average</span>
              <b>
                {monthData.monthAverage !== null
                  ? `${monthData.monthAverage}% over ${monthData.trackedDays} tracked days`
                  : 'No tracked days this month'}
              </b>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
