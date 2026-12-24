/** The mind-change trace for one member: what they believe now, and every nudge that got them here. */
import { useEffect } from 'react';
import { X } from 'lucide-react';
import { AvatarArt } from './avatars';
import { firstSentence, optionColor, personaTint, pct, signed } from '../lib/format';
import { traceEvents } from '../lib/selectors';
import { dismissError } from '../lib/director';
import { useSession } from '../lib/store';

export function TraceDrawer() {
  const traceFor = useSession((s) => s.traceFor);
  const s = useSession();
  const close = () => useSession.getState().set({ traceFor: null });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!traceFor) return null;
  const index = s.personas.findIndex((p) => p.id === traceFor);
  const persona = s.personas[index];
  if (!persona) return null;
  const events = traceEvents(s, traceFor);
  const current = events.at(-1)?.wave.stances[traceFor];

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" onClick={close} aria-hidden />
      <aside className="glass fixed inset-y-0 right-0 z-50 flex w-[min(400px,92vw)] flex-col border-l border-line shadow-2xl" role="dialog" aria-label={`How ${persona.name}'s mind changed`}>
        <header className="flex items-start gap-3 border-b border-line p-4">
          <AvatarArt avatarId={s.avatarIds[persona.id] ?? 'a01'} background={personaTint(Math.max(0, index))} className="h-11 w-11 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-semibold text-ink">{persona.name}</h2>
            <p className="truncate text-[12px] text-muted">{persona.role}</p>
          </div>
          <button onClick={close} className="ml-auto rounded-full p-1.5 text-subtle hover:bg-sunken hover:text-ink" aria-label="Close">
            <X size={16} />
          </button>
        </header>

        <div className="border-b border-line px-4 py-3">
          <p className="text-[12px] leading-relaxed text-muted">
            <span className="font-medium text-ink">Cares most about:</span> {persona.priority}
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">
            <span className="font-medium text-ink">Would change their mind if:</span> {persona.change_condition}
          </p>
        </div>

        <div className="border-b border-line px-4 py-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">Where they stand now</h3>
          <div className="mt-2">
            {s.options.map((option, i) => (
              <div key={option.id} className="mb-1.5 flex items-center gap-2 last:mb-0">
                <span className="w-16 truncate text-[12px] text-ink">{option.short}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
                  <span
                    className="block h-full rounded-full transition-all duration-700"
                    style={{ width: `${pct(current?.[option.id] ?? 0)}%`, background: optionColor(i, s.options.length) }}
                  />
                </span>
                <span className="tnum w-8 text-right text-[11px] text-muted">{pct(current?.[option.id] ?? 0)}%</span>
              </div>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">The shifts</h3>
          <ol className="mt-3 space-y-3">
            {events.map((event, i) => (
              <li key={event.wave.id} className="relative pl-4">
                <span className="absolute left-0 top-1.5 h-1.5 w-1.5 rounded-full" style={{ background: event.shift ? 'var(--vermilion)' : 'var(--line-strong)' }} aria-hidden />
                {i > 0 && <span className="absolute left-[2.5px] top-4 h-[calc(100%+2px)] w-px bg-line" aria-hidden />}
                <div className="text-[11px] uppercase tracking-[0.08em] text-subtle">{event.wave.label}</div>
                {event.trigger && (
                  <p className="mt-0.5 line-clamp-2 text-[12px] text-muted" title={event.trigger.text}>
                    {event.trigger.speakerId && event.trigger.speakerId !== persona.id && (
                      <span className="font-medium text-ink">
                        {s.personas.find((p) => p.id === event.trigger?.speakerId)?.name}:{' '}
                      </span>
                    )}
                    {firstSentence(event.trigger.text, 120)}
                  </p>
                )}
                {event.shift ? (
                  <p className="tnum mt-1 text-[12.5px] font-medium" style={{ color: optionColor(s.options.findIndex((o) => o.id === event.shift?.option.id), s.options.length) }}>
                    {signed(event.shift.delta)} toward {event.shift.option.short}
                  </p>
                ) : (
                  i === 0 && <p className="mt-0.5 text-[12px] text-muted">Their starting position.</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </>
  );
}

export function ErrorToast() {
  const error = useSession((s) => s.error);
  if (!error) return null;
  return (
    <div className="fixed bottom-5 left-1/2 z-[60] w-[min(520px,92vw)] -translate-x-1/2">
      <div className="card animate-rise flex items-start gap-3 rounded-xl border-vermilion/50 px-4 py-3">
        <p className="flex-1 text-[13px] leading-relaxed text-ink">{error}</p>
        <button onClick={() => dismissError()} className="rounded-full p-1 text-subtle hover:text-ink" aria-label="Dismiss">
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
