/** Mind-shift trajectory: one line per member, per-option probability across every scoring pass. */
import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { optionColor, personaColor } from '../lib/format';
import { wavesUpTo } from '../lib/selectors';
import { useSession } from '../lib/store';

interface Point {
  name: string;
  checkin?: boolean;
  [personaId: string]: number | boolean | string | undefined;
}

export function TrajectoryChart() {
  const s = useSession();
  const [optionId, setOptionId] = useState(s.options[0]?.id ?? '');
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
      const point: Point = { name: wave.label, checkin: wave.id === 'answer' };
      for (const persona of s.personas) point[persona.id] = Math.round((wave.stances[persona.id]?.[option?.id ?? ''] ?? 0) * 100);
      list.push(point);
    }
    return { points: list, labels: all.map((w) => w.label) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.slots, s.baseline, s.ack, s.followups, s.personas, option?.id]);

  if (!option) return null;
  const ackLabel = points.find((p) => p.checkin)?.name;

  return (
    <section className="card rounded-2xl p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-subtle">Mind-shift trajectory</h2>
        <div className="flex gap-1">
          {s.options.map((o, i) => (
            <button
              key={o.id}
              onClick={() => setOptionId(o.id)}
              className={tw(
                'rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors',
                o.id === option.id ? 'border-transparent text-white' : 'border-line text-muted hover:text-ink',
              )}
              style={o.id === option.id ? { background: optionColor(i, s.options.length) } : undefined}
            >
              {o.short}
            </button>
          ))}
        </div>
      </header>

      <div className="mt-3 h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--ink-subtle)' }} tickLine={false} axisLine={{ stroke: 'var(--line-strong)' }} interval={0} height={46} angle={-28} textAnchor="end" />
            <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--ink-subtle)' }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip
              contentStyle={{ background: 'var(--bg-raised)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12, color: 'var(--ink)' }}
              labelStyle={{ color: 'var(--ink-muted)', fontSize: 11 }}
              formatter={(value, name) => [`${value}% toward ${option.short}`, s.personas.find((p) => p.id === name)?.name ?? String(name)]}
            />
            {ackLabel && (
              <ReferenceLine x={ackLabel} stroke="var(--vermilion)" strokeDasharray="4 4" label={{ value: 'your answer', position: 'insideTopRight', fontSize: 10, fill: 'var(--vermilion)' }} />
            )}
            {s.personas.map((persona, index) => (
              <Line
                key={persona.id}
                type="monotone"
                dataKey={persona.id}
                name={persona.name}
                stroke={personaColor(index)}
                strokeWidth={2}
                dot={{ r: 2.5, fill: personaColor(index), strokeWidth: 0 }}
                activeDot={{ r: 4.5 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {s.personas.map((persona, index) => (
          <button
            key={persona.id}
            onClick={() => useSession.getState().set({ traceFor: persona.id })}
            className="inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink"
            title={`Trace ${persona.name}'s shifts`}
          >
            <span className="h-2 w-4 rounded-full" style={{ background: personaColor(index) }} aria-hidden />
            {persona.name}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-subtle">Every point is a Prism scoring pass — {labels.length} passes, one per turn, from first opening to verdict.</p>
    </section>
  );
}

function tw(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
