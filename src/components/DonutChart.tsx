interface DonutChartProps {
  percent: number;
  label?: string;
}

const RADIUS = 38;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function DonutChart({ percent, label }: DonutChartProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const dashOffset = CIRCUMFERENCE * (1 - clamped / 100);

  return (
    <svg
      className="donut chart-svg"
      viewBox="0 0 100 100"
      role="img"
      aria-label={label ?? `${clamped} percent`}
    >
      <circle
        cx="50"
        cy="50"
        r={RADIUS}
        fill="none"
        stroke="var(--border)"
        strokeWidth="13"
      />
      <circle
        cx="50"
        cy="50"
        r={RADIUS}
        fill="none"
        stroke="var(--ink)"
        strokeWidth="13"
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 50 50)"
      />
      <text x="50" y="56" fontSize="20">
        {clamped}%
      </text>
    </svg>
  );
}
