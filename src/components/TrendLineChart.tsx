import type { WeekTrendPoint } from '../lib/analytics';

interface TrendLineChartProps {
  points: WeekTrendPoint[];
  deltaFromEarlierAvg: number | null;
}

export function TrendLineChart({ points, deltaFromEarlierAvg }: TrendLineChartProps) {
  if (points.length < 2) {
    return (
      <p className="empty-state">
        Fill in at least two weeks to see a weekly trend.
      </p>
    );
  }

  const W = 420;
  const H = 172;
  const padL = 36;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const coords = points.map((p, idx) => ({
    ...p,
    x: padL + (idx * plotW) / (points.length - 1),
    y: padT + plotH * (1 - p.percent / 100),
  }));

  const pathD = coords
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const statusText =
    deltaFromEarlierAvg === null
      ? '—'
      : Math.abs(deltaFromEarlierAvg) < 5
        ? 'Steady'
        : deltaFromEarlierAvg > 0
          ? `Improving (+${deltaFromEarlierAvg})`
          : `Slipping (${deltaFromEarlierAvg})`;

  return (
    <div>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Weekly completion trend"
      >
        {[0, 50, 100].map((val) => {
          const y = padT + plotH * (1 - val / 100);
          return (
            <g key={val}>
              <line x1={padL - 4} x2={W - 6} y1={y} y2={y} stroke="var(--border-light)" />
              <text x={padL - 8} y={y + 4} fontSize="10" textAnchor="end">
                {val}
              </text>
            </g>
          );
        })}

        <path d={pathD} fill="none" stroke="var(--ink)" strokeWidth="2.5" />

        {coords.map((p) => (
          <g key={p.weekStart}>
            <circle cx={p.x} cy={p.y} r="4.5" fill="var(--ink)" />
            <text x={p.x} y={p.y - 9} fontSize="10.5" fontWeight="700" textAnchor="middle">
              {p.percent}%
            </text>
            <text x={p.x} y={H - 8} fontSize="9.5" textAnchor="middle">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
      <div className="ln">
        <span>Latest vs earlier average</span>
        <b className={deltaFromEarlierAvg !== null && deltaFromEarlierAvg >= 0 ? 'up' : 'dn'}>
          {statusText}
        </b>
      </div>
    </div>
  );
}
