import { useState } from 'react';
import type { DayStats } from '../lib/analytics';
import { getWeekdayLabel } from '../lib/dates';

interface OverallBarChartProps {
  stats: DayStats[];
}

export function OverallBarChart({ stats }: OverallBarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxItems = Math.max(
    4,
    Math.ceil(Math.max(...stats.map((s) => s.total), 0) / 2) * 2,
  );

  const W = 560;
  const H = 228;
  const L = 40;
  const B = 28;
  const T = 14;
  const bandW = (W - L - 10) / 7;
  const barW = bandW * 0.62;

  const gridSteps: number[] = [];
  const step = maxItems > 10 ? Math.ceil(maxItems / 5 / 2) * 2 : 2;
  for (let v = 0; v <= maxItems; v += step) {
    gridSteps.push(v);
  }

  const hovered = hoveredIdx !== null ? stats[hoveredIdx] : null;

  return (
    <div className="chart-wrap">
      {hovered && (
        <div className="chart-tooltip">
          {getWeekdayLabel(hovered.date, 'long')}: {hovered.completed}/{hovered.total} ({hovered.percent}%)
        </div>
      )}
      <svg
        className="chart-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Items completed per day"
      >
        {gridSteps.map((v) => {
          const y = T + (H - T - B) * (1 - v / maxItems);
          return (
            <g key={v}>
              <line x1={L} x2={W - 6} y1={y} y2={y} stroke="var(--border-light)" />
              <text x={L - 8} y={y + 4} fontSize="11" textAnchor="end">
                {v}
              </text>
            </g>
          );
        })}

        {stats.map((s, idx) => {
          const x = L + idx * bandW + bandW * 0.19;
          const hTotal = ((H - T - B) * s.total) / maxItems;
          const hDone = ((H - T - B) * s.completed) / maxItems;
          return (
            <g
              key={s.date}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={x}
                y={H - B - hTotal}
                width={barW}
                height={hTotal}
                fill="var(--bar-track)"
              />
              <rect
                x={x}
                y={H - B - hDone}
                width={barW}
                height={hDone}
                fill="var(--ink)"
              />
              <text
                x={x + barW / 2}
                y={H - 8}
                fontSize="12"
                fontWeight="600"
                textAnchor="middle"
              >
                {getWeekdayLabel(s.date, 'short')}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
