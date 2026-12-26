/** The sabha mark: two opposing geometric arcs weaving into an "S" with a live decision diamond in negative space. */
import { optionColor } from '../lib/format';
import { useSession } from '../lib/store';

export function Logo({ size = 26 }: { size?: number }) {
  const options = useSession((s) => s.options);
  const baseline = useSession((s) => s.baseline);

  const count = options.length === 2 ? 2 : 3;
  const colors = Array.from({ length: count }, (_, i) => optionColor(i, count));

  const totals: Record<string, number> = {};
  for (const mine of Object.values(baseline?.stances ?? {})) {
    for (const [id, value] of Object.entries(mine)) totals[id] = (totals[id] ?? 0) + value;
  }
  const leadIndex = options.length
    ? options.reduce((best, o, i) => ((totals[o.id] ?? 0) > (totals[options[best].id] ?? 0) ? i : best), 0)
    : -1;
  const sparkColor = leadIndex >= 0 ? colors[leadIndex] : 'var(--vermilion)';

  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className="shrink-0 overflow-visible"
      aria-hidden
    >
      {/* Voice A — upper monolith sweeping in from top-right to center */}
      <path
        d="M27.5 6.5C27.5 5.1 26.4 4 25 4H12.5C7.25 4 3 8.25 3 13.5C3 14.9 4.1 16 5.5 16H11.5C12.9 16 14 14.9 14 13.5C14 11.84 15.34 10.5 17 10.5H25C26.4 10.5 27.5 9.4 27.5 8V6.5Z"
        fill="var(--ink)"
      />
      {/* Voice B — opposing lower monolith rising from bottom-left to meet it */}
      <path
        d="M4.5 25.5C4.5 26.9 5.6 28 7 28H19.5C24.75 28 29 23.75 29 18.5C29 17.1 27.9 16 26.5 16H20.5C19.1 16 18 17.1 18 18.5C18 20.16 16.66 21.5 15 21.5H7C5.6 21.5 4.5 22.6 4.5 24V25.5Z"
        fill="var(--ink)"
        opacity="0.72"
      />
      {/* The decision diamond — ignited in the negative space where the two sides meet */}
      <path
        d="M16 11.2L20.8 16L16 20.8L11.2 16Z"
        fill={sparkColor}
        className="transition-colors duration-500"
      />
    </svg>
  );
}
