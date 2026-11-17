import { cn } from "@/lib/utils";

type Point = { label?: string; value: number };

function geometry(values: number[], width: number, height: number, pad = 6) {
  if (values.length === 0) return { line: "", area: "", points: [] as { x: number; y: number }[] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const usableW = width - pad * 2;
  const usableH = height - pad * 2;
  const points = values.map((value, i) => ({
    x: pad + (values.length === 1 ? usableW / 2 : (i / (values.length - 1)) * usableW),
    y: pad + usableH - ((value - min) / span) * usableH,
  }));
  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(" ");
  const area = points.length
    ? `${line} L${points[points.length - 1].x.toFixed(2)} ${height} L${points[0].x.toFixed(2)} ${height} Z`
    : "";
  return { line, area, points };
}

export function Sparkline({
  values,
  label,
  className,
  tone = "brand",
}: {
  values: number[];
  label: string;
  className?: string;
  tone?: "brand" | "teal" | "rose" | "gold";
}) {
  const colors = {
    brand: "#4f8cff",
    teal: "#22d3a7",
    rose: "#ff5c7a",
    gold: "#e7c27a",
  };
  const color = colors[tone];
  const { line } = geometry(values, 120, 36, 3);
  return (
    <svg
      viewBox="0 0 120 36"
      preserveAspectRatio="none"
      className={cn("h-9 w-24", className)}
      role="img"
      aria-label={label}
    >
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AreaChart({
  values,
  label,
  className,
  height = 220,
  showGrid = true,
  tone = "brand",
  points,
}: {
  values: number[];
  label: string;
  className?: string;
  height?: number;
  showGrid?: boolean;
  tone?: "brand" | "teal" | "gold" | "rose";
  points?: Point[];
}) {
  const width = 720;
  const { area, line, points: coords } = geometry(values, width, height, 10);
  const color =
    tone === "teal" ? "#22d3a7" : tone === "gold" ? "#e7c27a" : tone === "rose" ? "#ff5c7a" : "#4f8cff";
  const gradId = `area-${tone}-${values.length}-${Math.round(values[0] ?? 0)}`;
  const last = coords[coords.length - 1];
  const first = coords[0];

  return (
    <div className={cn("relative w-full", className)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height }}
        role="img"
        aria-label={label}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {showGrid &&
          [0.2, 0.4, 0.6, 0.8].map((ratio) => (
            <line
              key={ratio}
              x1="0"
              x2={width}
              y1={height * ratio}
              y2={height * ratio}
              stroke="rgba(120,155,210,0.10)"
              strokeDasharray="4 7"
            />
          ))}
        {area && <path d={area} fill={`url(#${gradId})`} />}
        {line && <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="draw-line" />}
        {last && <circle cx={last.x} cy={last.y} r="4" fill={color} />}
        {last && <circle cx={last.x} cy={last.y} r="10" fill={color} opacity="0.16" />}
        {first && <circle cx={first.x} cy={first.y} r="2.5" fill={color} opacity="0.5" />}
      </svg>
      {points && points.length > 0 && (
        <div className="mt-1 flex items-center justify-between text-[0.62rem] text-muted">
          <span>{points[0]?.label}</span>
          <span>{points[points.length - 1]?.label}</span>
        </div>
      )}
    </div>
  );
}

export function DonutChart({
  segments,
  label,
  size = 168,
}: {
  segments: { label: string; value: number; color: string }[];
  label: string;
  size?: number;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg
        viewBox="0 0 140 140"
        width={size}
        height={size}
        role="img"
        aria-label={label}
        style={{ transform: "rotate(-90deg)" }}
      >
        <circle cx="70" cy="70" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="16" />
        {segments.map((s) => {
          const fraction = s.value / total;
          const dash = fraction * circumference;
          const el = (
            <circle
              key={s.label}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={s.color}
              strokeWidth="16"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
            />
          );
          offset += dash;
          return el;
        })}
      </svg>
      <ul className="space-y-2">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2 text-[0.76rem] text-soft">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            <span>{s.label}</span>
            <span className="tabular ml-auto font-semibold text-white">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
