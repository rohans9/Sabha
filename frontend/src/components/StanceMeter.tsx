/** The Prism telemetry meter: hero lead %, stacked consensus spectrum, live shift ticker, member scorecards. */
import { ArrowUpRight } from 'lucide-react';
import { AvatarArt } from './avatars';
import { averageStance, dominant, optionColor, personaColor, personaTint, pct, signed } from '../lib/format';
import { currentShifts, currentWave, estimating } from '../lib/selectors';
import { useSession } from '../lib/store';
import { Dots } from './ui';

export function StanceMeter() {
  const s = useSession();
  const wave = currentWave(s);
  const shifts = currentShifts(s);
  const shimmer = estimating(s);
  const avg = averageStance(s.personas, wave?.stances, s.options);
  const leadOption = s.options.reduce(
    (best, o, i) => ((avg[o.id] ?? 0) > (avg[best.option.id] ?? 0) ? { option: o, index: i } : best),
    { option: s.options[0], index: 0 },
  );

  return (
    <section className="card rounded-[22px] p-5">
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
          Live Consensus
        </h2>
        <span className="font-mono-num rounded-md border border-line bg-sunken/70 px-2 py-0.5 text-[10px] font-medium text-muted">
          {wave?.label ?? 'baseline'}
        </span>
      </header>

      {/* Hero lead percentage */}
      {leadOption.option && (
        <div className="mt-3 flex items-baseline gap-2.5">
          <span
            className="font-mono-num text-[44px] font-bold leading-none tracking-tight"
            style={{ color: optionColor(leadOption.index, s.options.length) }}
          >
            {pct(avg[leadOption.option.id])}%
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-ink">{leadOption.option.label}</p>
            <p className="text-[11px] text-subtle">leading the table average</p>
          </div>
        </div>
      )}

      {/* Tug-of-war spectrum bar */}
      <div className={shimmer ? 'estimating mt-4 rounded-xl' : 'mt-4'}>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-sunken p-0.5">
          {s.options.map((option, i) => {
            const val = pct(avg[option.id]);
            return (
              <div
                key={option.id}
                title={`${option.label}: ${val}%`}
                className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-700 ease-out"
                style={{ width: `${val}%`, background: optionColor(i, s.options.length) }}
              />
            );
          })}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
          {s.options.map((option, i) => (
            <div key={option.id} className="flex items-center gap-1.5 text-[11.5px]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: optionColor(i, s.options.length) }}
                aria-hidden
              />
              <span className="font-medium text-ink">{option.short}</span>
              <span className="font-mono-num text-muted">{pct(avg[option.id])}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Live shift ticker */}
      {shifts.length > 0 && (
        <div className="mt-4 border-t border-line pt-3.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
              Shift ticker
            </span>
            <span className="text-[10.5px] text-subtle">click for receipt</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {shifts.map((shift) => {
              const index = Math.max(0, s.personas.findIndex((p) => p.id === shift.personaId));
              const name = s.personas[index]?.name ?? '—';
              const optColor = optionColor(
                s.options.findIndex((o) => o.id === shift.option.id),
                s.options.length,
              );
              return (
                <button
                  key={`${shift.personaId}:${shift.option.id}`}
                  onClick={() => useSession.getState().set({ traceFor: shift.personaId })}
                  className="font-mono-num animate-pop-pill animate-flash inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-sunken/70 px-2.5 py-0.5 text-[11px] font-semibold text-ink transition-colors hover:border-vermilion/70"
                >
                  <span style={{ color: personaColor(index) }}>{name}</span>
                  <span style={{ color: optColor }}>{signed(shift.delta)}%</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Member scorecards */}
      <div className="mt-4 space-y-1 border-t border-line pt-3.5">
        {s.personas.map((persona, index) => {
          const mine = wave?.stances?.[persona.id];
          const lead = dominant(s.options, mine);
          return (
            <button
              key={persona.id}
              onClick={() => useSession.getState().set({ traceFor: persona.id })}
              className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-sunken/80"
            >
              <AvatarArt
                avatarId={s.avatarIds[persona.id] ?? 'a01'}
                background={personaTint(index)}
                className="h-7 w-7 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[12.5px] font-semibold text-ink">{persona.name}</span>
                  <span className="font-mono-num text-[11px] font-semibold text-muted">{pct(lead.prob)}%</span>
                </div>
                <div className="mt-1 flex h-1.5 w-full overflow-hidden rounded-full bg-sunken">
                  {s.options.map((option, i) => (
                    <span
                      key={option.id}
                      className="h-full transition-all duration-700 ease-out"
                      style={{
                        width: `${pct(mine?.[option.id] ?? 0)}%`,
                        background: optionColor(i, s.options.length),
                      }}
                    />
                  ))}
                </div>
              </div>
              <ArrowUpRight
                size={13}
                className="shrink-0 text-subtle opacity-0 transition-opacity group-hover:opacity-100"
              />
            </button>
          );
        })}
      </div>

      {shimmer && (
        <div className="font-mono-num mt-3 flex items-center gap-2 text-[10.5px] uppercase tracking-[0.1em] text-vermilion">
          <Dots /> Prism re-scoring…
        </div>
      )}
    </section>
  );
}
