/** Mind-shift trajectory: crisp dual-mode lines, unclipped labels, and interactive member focus. */
import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { optionColor, personaColor } from '../lib/format';
import { wavesUpTo } from '../lib/selectors';
import { useSession } from '../lib/store';

interface Point {
  name: string;
  fullName: string;
  checkin?: boolean;
  [personaId: string]: number | boolean | string | undefined;
}

function shortAxisLabel(label: string): string {
  if (/before/i.test(label)) return 'Start';
  if (/check-?in/i.test(label)) return 'You';
  return label.replace(/Opening\s*·\s*/i, 'O').replace(/Round\s*1\s*·\s*/i, 'R1·').replace(/Round\s*2\s*·\s*/i, 'R2·');
}

export function TrajectoryChart() {
  const s = useSession();
  const [optionId, setOptionId] = useState(s.options[0]?.id ?? '');
  const [focused, setFocused] = useState<string | null>(null);
  const option = s.options.find((o) => o.id === optionId) ?? s.options[0];

  const { points, labels } = useMemo(() => {
    const waves = wavesUpTo(s, s.slots.length - 1);
    const ackIn = waves.some((w) => w.id === 'answer');
    const extra = ackIn ? [] : s.followups.map((f) => f.wave);
    const all = [...waves, ...extra];
    const seen = new Set<string>();
    const list: Point[] = [];
    for (const wave of all) {
      if (seen.has(wave.id)) continue;
      seen.add(wave.id);
      const point: Point = {
        name: shortAxisLabel(wave.label),
        fullName: wave.label,
        checkin: wave.id === 'answer',
      };
      for (const persona of s.personas) {
        point[persona.id] = Math.round((wave.stances[persona.id]?.[option?.id ?? ''] ?? 0) * 100);
      }
      list.push(point);
    }
    return { points: list, labels: all.map((w) => w.label) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.slots, s.baseline, s.ack, s.followups, s.personas, option?.id]);

  if (!option) return null;
  const ackLabel = points.find((p) => p.checkin)?.name;

  return (
    <section className="card rounded-2xl p-5">
      <header className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
            Mind-shift trajectory
          </h2>
          <p className="mt-0.5 text-[12px] text-muted">
            Support for <span className="font-medium text-ink">{option.label}</span> across {labels.length} Prism passes
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {s.options.map((o, i) => {
            const active = o.id === option.id;
            return (
              <button
                key={o.id}
                onClick={() => setOptionId(o.id)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-[11.5px] font-medium transition-all ${
                  active ? 'border-transparent text-white shadow-xs' : 'border-line bg-sunken/40 text-muted hover:text-ink'
                }`}
                style={active ? { background: optionColor(i, s.options.length) } : undefined}
              >
                {o.short}
              </button>
            );
          })}
        </div>
      </header>

      <div className="mt-4 h-[270px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 14, right: 16, bottom: 4, left: -12 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 11, fill: 'var(--ink-subtle)' }}
              tickLine={false}
              axisLine={{ stroke: 'var(--line-strong)' }}
              padding={{ left: 12, right: 12 }}
              height={32}
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fontSize: 10.5, fill: 'var(--ink-subtle)' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => `${v}%`}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--bg-raised)',
                border: '1px solid var(--line-strong)',
                borderRadius: 14,
                fontSize: 12,
                color: 'var(--ink)',
                boxShadow: 'var(--shadow-card)',
              }}
              labelStyle={{ color: 'var(--ink-muted)', fontSize: 11, fontWeight: 600, marginBottom: 4 }}
              labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullName ?? String(_label)}
              formatter={(value, name) => [`${value}% toward ${option.short}`, String(name)]}
            />
            {ackLabel && (
              <ReferenceLine
                x={ackLabel}
                stroke="var(--vermilion)"
                strokeDasharray="4 4"
                label={{
                  value: 'Your answer',
                  position: 'top',
                  fontSize: 10.5,
                  fontWeight: 600,
                  fill: 'var(--vermilion)',
                }}
              />
            )}
            {s.personas.map((persona, index) => {
              const color = personaColor(index);
              const dimmed = focused !== null && focused !== persona.id;
              return (
                <Line
                  key={persona.id}
                  type="monotone"
                  dataKey={persona.id}
                  name={persona.name}
                  stroke={color}
                  strokeWidth={focused === persona.id ? 3.2 : 2.3}
                  strokeOpacity={dimmed ? 0.2 : 1}
                  dot={{ r: focused === persona.id ? 4 : 3, fill: color, strokeWidth: 0 }}
                  activeDot={{ r: 5.5, fill: color, stroke: 'var(--bg-raised)', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
        {s.personas.map((persona, index) => {
          const isFocused = focused === persona.id;
          return (
            <button
              key={persona.id}
              onMouseEnter={() => setFocused(persona.id)}
              onMouseLeave={() => setFocused(null)}
              onClick={() => useSession.getState().set({ traceFor: persona.id })}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-all ${
                isFocused
                  ? 'border-line-strong bg-sunken text-ink'
                  : 'border-line bg-raised/70 text-muted hover:border-line-strong hover:text-ink'
              }`}
              title={`Click to open ${persona.name}'s trace`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: personaColor(index) }}
                aria-hidden
              />
              {persona.name}
            </button>
          );
        })}
        <span className="ml-auto text-[11px] text-subtle">Hover to isolate · click for trace</span>
      </div>
    </section>
  );
}
