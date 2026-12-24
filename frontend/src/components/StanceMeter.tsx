/** The Prism stance meter: where the table stands now, and who just moved. */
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

  return (
    <section className="card rounded-2xl p-4">
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-subtle">Stance meter</h2>
        <span className="text-[11px] text-subtle">{wave?.label ?? 'before the debate'}</span>
      </header>

      <div className={shimmer ? 'estimating mt-3 rounded-lg' : 'mt-3'}>
        {s.options.map((option, i) => (
          <div key={option.id} className="mb-2 last:mb-0">
            <div className="flex items-baseline justify-between text-[12px]">
              <span className="flex items-center gap-1.5 font-medium text-ink">
                <span className="h-2 w-2 rounded-full" style={{ background: optionColor(i, s.options.length) }} />
                {option.short}
              </span>
              <span className="tnum text-muted">{pct(avg[option.id])}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sunken">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{ width: `${pct(avg[option.id])}%`, background: optionColor(i, s.options.length) }}
              />
            </div>
          </div>
        ))}
      </div>

      {shifts.length > 0 && (
        <div className="mt-3 border-t border-line pt-3">
          <div className="text-[11px] uppercase tracking-[0.1em] text-subtle">Just moved</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {shifts.map((shift) => {
              const index = s.personas.findIndex((p) => p.id === shift.personaId);
              const name = s.personas[index]?.name ?? '—';
              return (
                <button
                  key={`${shift.personaId}:${shift.option.id}`}
                  onClick={() => useSession.getState().set({ traceFor: shift.personaId })}
                  className="tnum animate-flash rounded-full border border-line bg-raised px-2 py-0.5 text-[11px] font-medium text-ink hover:border-vermilion/50"
                  title={`Why ${name} moved — trace the shift`}
                >
                  <span className="font-semibold" style={{ color: personaColor(Math.max(0, index)) }}>
                    {name}
                  </span>{' '}
                  <span style={{ color: optionColor(s.options.findIndex((o) => o.id === shift.option.id), s.options.length) }}>
                    {signed(shift.delta)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3 border-t border-line pt-3">
        <div className="grid grid-cols-1 gap-1">
          {s.personas.map((persona, index) => {
            const mine = wave?.stances?.[persona.id];
            const lead = dominant(s.options, mine);
            return (
              <button
                key={persona.id}
                onClick={() => useSession.getState().set({ traceFor: persona.id })}
                className="flex items-center gap-2 rounded-lg px-1 py-1 text-left transition-colors hover:bg-sunken"
                title={`How ${persona.name}'s mind changed`}
              >
                <AvatarArt avatarId={s.avatarIds[persona.id] ?? 'a01'} background={personaTint(index)} className="h-6 w-6 shrink-0" />
                <span className="w-[72px] shrink-0 truncate text-[12px] font-medium text-ink">{persona.name}</span>
                <span className="flex h-2 flex-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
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
                </span>
                <span className="tnum w-8 shrink-0 text-right text-[11px] text-muted">{pct(lead.prob)}%</span>
              </button>
            );
          })}
        </div>
      </div>

      {shimmer && (
        <div className="mt-2 flex items-center gap-2 text-[11px] text-subtle">
          <Dots /> Prism is re-reading the table…
        </div>
      )}
    </section>
  );
}
