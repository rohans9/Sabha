/** Council v2: Split studio stage — ready amphitheater left, framing deck & roster right. */
import { useState } from 'react';
import { Lock, Play, Users } from 'lucide-react';
import { startDebate } from '../lib/director';
import { optionColor, personaTint } from '../lib/format';
import { useSession } from '../lib/store';
import { AvatarArt } from '../components/avatars';
import { RoundTable } from '../components/RoundTable';
import { PersonaModal } from '../components/PersonaModal';
import { Button } from '../components/ui';

export function Council() {
  const s = useSession();
  const [customize, setCustomize] = useState(false);

  return (
    <div className="stage-bg flex min-h-[calc(100dvh-3.75rem)] items-center">
      <div className="mx-auto grid w-full max-w-[1280px] gap-8 px-4 pb-12 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_420px] lg:items-center">
        {/* Left Amphitheater */}
        <div className="flex flex-col items-center">
          <RoundTable
            compact
            center={
              <span className="font-mono-num inline-flex items-center rounded-full border border-vermilion/40 bg-raised/90 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-vermilion-deep">
                {s.personas.length} / 7 seats ready
              </span>
            }
          />
        </div>

        {/* Right Framing Deck */}
        <section className="card animate-rise rounded-[26px] p-6 sm:p-7">
          <p className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.14em] text-vermilion">
            Chamber locked
          </p>
          <h1 className="mt-2 font-display text-[32px] leading-[1.06] text-ink">
            {s.title || 'The question before the council'}
          </h1>

          <div className="mt-4 flex flex-wrap gap-2">
            {s.options.map((option, i) => (
              <span
                key={option.id}
                className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-semibold"
                style={{
                  color: optionColor(i, s.options.length),
                  borderColor: `color-mix(in oklab, ${optionColor(i, s.options.length)} 35%, transparent)`,
                  background: `color-mix(in oklab, ${optionColor(i, s.options.length)} 10%, transparent)`,
                }}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: optionColor(i, s.options.length) }} />
                {option.label}
              </span>
            ))}
          </div>

          {/* Mini avatar stack */}
          <div className="mt-5 flex items-center justify-between border-y border-line py-3.5">
            <div className="flex -space-x-2">
              {s.personas.map((p, i) => (
                <div key={p.id} className="h-9 w-9 rounded-full ring-2 ring-raised" title={`${p.name} — ${p.role}`}>
                  <AvatarArt avatarId={s.avatarIds[p.id] ?? 'a01'} background={personaTint(i)} className="h-full w-full" />
                </div>
              ))}
            </div>
            <button
              onClick={() => setCustomize(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-sunken/50 px-3 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:border-vermilion/60"
            >
              <Users size={13} /> Edit seats
            </button>
          </div>

          <p className="mt-4 flex items-start gap-2 text-[12.5px] leading-relaxed text-muted">
            <Lock size={14} className="mt-0.5 shrink-0 text-subtle" />
            Each member writes a blind opening before hearing the room and keeps a private condition for changing their mind.
          </p>

          <Button onClick={() => void startDebate()} className="mt-6 h-11 w-full text-[14px] font-semibold">
            <Play size={15} /> Open the debate
          </Button>
        </section>
      </div>

      <PersonaModal open={customize} onClose={() => setCustomize(false)} />
    </div>
  );
}
