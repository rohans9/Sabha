/** The Sabha mark: stance arcs around a dashed round table, center node on the leading option. */
import { optionColor } from '../lib/format';
import { useSession } from '../lib/store';

export function Logo({ size = 30 }: { size?: number }) {
  const options = useSession((s) => s.options);
  const baseline = useSession((s) => s.baseline);

  const count = options.length === 2 ? 2 : 3;
  const colors = Array.from({ length: count }, (_, i) => optionColor(i, count));

  // The centre node follows whichever option the table, on average, favours.
  const totals: Record<string, number> = {};
  for (const mine of Object.values(baseline?.stances ?? {})) {
    for (const [id, value] of Object.entries(mine)) totals[id] = (totals[id] ?? 0) + value;
  }
  const leadIndex = options.length
    ? options.reduce((best, o, i) => ((totals[o.id] ?? 0) > (totals[options[best].id] ?? 0) ? i : best), 0)
    : -1;

  const r = 12.6;
  const sweep = count === 2 ? 118 : 104;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const arc = (start: number) => {
    const x1 = 16 + r * Math.cos(rad(start));
    const y1 = 16 + r * Math.sin(rad(start));
    const x2 = 16 + r * Math.cos(rad(start + sweep));
    const y2 = 16 + r * Math.sin(rad(start + sweep));
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden>
      <ellipse
        cx="16" cy="16.6" rx="9.4" ry="6.8" fill="none"
        stroke="var(--ink)" strokeOpacity="0.45" strokeWidth="1.1" strokeDasharray="2.3 2.7"
      />
      {colors.map((stroke, i) => (
        <path
          key={i}
          d={arc(-90 + (360 / count) * i)}
          fill="none"
          stroke={stroke}
          strokeWidth={i === leadIndex ? 2.8 : 1.9}
          strokeLinecap="round"
          opacity={i === leadIndex ? 1 : 0.55}
        />
      ))}
      <circle cx="16" cy="16.6" r="2.4" fill={leadIndex >= 0 ? colors[leadIndex] : 'var(--ink)'} opacity={leadIndex >= 0 ? 1 : 0.5} />
    </svg>
  );
}
