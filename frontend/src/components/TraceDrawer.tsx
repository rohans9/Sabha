/** The mind-change trace drawer & elevated error toast. */
import { useEffect } from 'react';
import { AlertCircle, X } from 'lucide-react';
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
  const index = Math.max(0, s.personas.findIndex((p) => p.id === traceFor));
  const persona = s.personas[index];
  if (!persona) return null;
  const events = traceEvents(s, traceFor);
  const start = events[0]?.wave.stances[traceFor];
  const current = events.at(-1)?.wave.stances[traceFor];

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]" onClick={close} aria-hidden />
      <aside
        className="card-float animate-slide-in-right fixed inset-y-0 right-0 z-50 flex w-[min(420px,94vw)] flex-col rounded-none border-y-0 border-r-0 border-l border-line-strong"
        role="dialog"
        aria-label={`How ${persona.name}'s mind changed`}
      >
        <header className="flex items-start gap-3 border-b border-line p-5">
          <AvatarArt
            avatarId={s.avatarIds[persona.id] ?? 'a01'}
            background={personaTint(index)}
            className="h-12 w-12 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="font-display text-[20px] font-semibold leading-tight text-ink">{persona.name}</h2>
            <p className="mt-0.5 truncate text-[12.5px] text-muted">{persona.role}</p>
          </div>
          <button
            onClick={close}
            className="ml-auto cursor-pointer rounded-full p-1.5 text-subtle transition-colors hover:bg-sunken hover:text-ink"
            aria-label="Close trace"
          >
            <X size={16} />
          </button>
        </header>

        <div className="space-y-2 border-b border-line bg-sunken/30 px-5 py-3.5">
          <p className="text-[12.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">Cares most about:</span> {persona.priority}
          </p>
          <p className="text-[12.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">Private mind-change condition:</span> {persona.change_condition}
          </p>
        </div>

        <div className="border-b border-line px-5 py-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-subtle">
            Where they stand now
          </h3>
          <div className="mt-2.5 space-y-2">
            {s.options.map((option, i) => {
              const nowPct = pct(current?.[option.id] ?? 0);
              const startPct = pct(start?.[option.id] ?? 0);
              const diff = nowPct - startPct;
              return (
                <div key={option.id} className="flex items-center gap-2.5">
                  <span className="w-20 truncate text-[12px] font-medium text-ink">{option.short}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-sunken">
                    <span
                      className="block h-full rounded-full transition-all duration-700"
                      style={{ width: `${nowPct}%`, background: optionColor(i, s.options.length) }}
                    />
                  </span>
                  <span className="tnum w-9 text-right text-[11.5px] font-semibold text-ink">{nowPct}%</span>
                  {events.length > 1 && Math.abs(diff) >= 1 && (
                    <span
                      className="tnum w-9 text-right text-[10.5px] font-semibold"
                      style={{ color: optionColor(i, s.options.length) }}
                    >
                      {diff > 0 ? `+${diff}` : `−${Math.abs(diff)}`}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-subtle">
            Receipt timeline
          </h3>
          <ol className="mt-3.5 space-y-3.5">
            {events.map((event, i) => (
              <li key={event.wave.id} className="relative pl-5">
                <span
                  className="absolute left-0 top-1.5 h-2 w-2 rounded-full ring-4 ring-raised"
                  style={{ background: event.shift ? 'var(--vermilion)' : 'var(--line-strong)' }}
                  aria-hidden
                />
                {i < events.length - 1 && (
                  <span className="absolute left-[3.5px] top-4 h-[calc(100%+4px)] w-px bg-line-strong/80" aria-hidden />
                )}
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-subtle">
                  {event.wave.label}
                </div>
                {event.trigger && (
                  <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-muted" title={event.trigger.text}>
                    {event.trigger.speakerId && event.trigger.speakerId !== persona.id && (
                      <span className="font-semibold text-ink">
                        {s.personas.find((p) => p.id === event.trigger?.speakerId)?.name}:{' '}
                      </span>
                    )}
                    {firstSentence(event.trigger.text, 130)}
                  </p>
                )}
                {event.shift ? (
                  <span
                    className="tnum mt-1.5 inline-flex items-center rounded-full border border-line-strong bg-sunken/60 px-2 py-0.5 text-[11.5px] font-semibold"
                    style={{
                      color: optionColor(
                        s.options.findIndex((o) => o.id === event.shift?.option.id),
                        s.options.length,
                      ),
                    }}
                  >
                    {signed(event.shift.delta)}% toward {event.shift.option.short}
                  </span>
                ) : (
                  i === 0 && <p className="mt-0.5 text-[12px] text-subtle">Their initial blind opening position.</p>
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
    <div className="fixed bottom-5 left-1/2 z-[60] w-[min(540px,92vw)] -translate-x-1/2">
      <div className="card-float animate-rise flex items-start gap-3 rounded-2xl border-vermilion/45 px-4 py-3.5">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-vermilion-soft text-vermilion">
          <AlertCircle size={14} />
        </span>
        <p className="flex-1 text-[13px] leading-relaxed text-ink">{error}</p>
        <button
          onClick={() => dismissError()}
          className="cursor-pointer rounded-full p-1 text-subtle transition-colors hover:bg-sunken hover:text-ink"
          aria-label="Dismiss message"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
