/** Assembly v2: Split studio stage — amphitheater fills on the left, live convening dossier on the right. */
import { FastForward } from 'lucide-react';
import { skipAssembly } from '../lib/director';
import { optionColor, personaTint } from '../lib/format';
import { useSession } from '../lib/store';
import { AvatarArt } from '../components/avatars';
import { RoundTable } from '../components/RoundTable';
import { Button, Spinner } from '../components/ui';

export function Assembly() {
  const status = useSession((s) => s.assemblyStatus);
  const title = useSession((s) => s.title);
  const options = useSession((s) => s.options);
  const personas = useSession((s) => s.personas);
  const avatarIds = useSession((s) => s.avatarIds);
  const seated = useSession((s) => s.seated);

  return (
    <div className="stage-bg flex min-h-[calc(100dvh-3.75rem)] items-center">
      <div className="mx-auto grid w-full max-w-[1280px] gap-8 px-4 pb-12 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_400px] lg:items-center">
        {/* Left Amphitheater */}
        <div className="flex flex-col items-center">
          <RoundTable
            compact
            center={
              <div className="card-float rounded-2xl px-4 py-3 text-center">
                <Spinner className="mx-auto text-vermilion" />
                <p className="font-mono-num mt-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
                  Convening · {Math.min(seated, personas.length)} / {personas.length || '…'}
                </p>
              </div>
            }
          />
        </div>

        {/* Right Convening Dossier */}
        <aside className="card animate-rise rounded-[26px] p-6">
          <div className="flex items-center gap-2 font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.14em] text-vermilion">
            <span className="h-2 w-2 rounded-full bg-vermilion animate-pulse" />
            Assembling chamber
          </div>
          <h1 className="mt-2.5 font-display text-[30px] leading-[1.08] text-ink">
            {title || 'Reading your dilemma…'}
          </h1>
          <p className="mt-2 text-[13.5px] text-muted">{status}</p>

          {options.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-4">
              {options.map((option, i) => (
                <span
                  key={option.id}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-semibold"
                  style={{
                    color: optionColor(i, options.length),
                    borderColor: `color-mix(in oklab, ${optionColor(i, options.length)} 35%, transparent)`,
                    background: `color-mix(in oklab, ${optionColor(i, options.length)} 10%, transparent)`,
                  }}
                >
                  {option.label}
                </span>
              ))}
            </div>
          )}

          {personas.length > 0 && (
            <ul className="mt-5 divide-y divide-line border-y border-line">
              {personas.map((p, i) => {
                const isSeated = i < seated;
                return (
                  <li
                    key={p.id}
                    className={`flex items-center gap-3 py-2.5 transition-opacity duration-300 ${
                      isSeated ? 'opacity-100' : 'opacity-30'
                    }`}
                  >
                    <AvatarArt
                      avatarId={avatarIds[p.id] ?? 'a01'}
                      background={personaTint(i)}
                      className="h-8 w-8 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{p.name}</p>
                      <p className="truncate text-[11px] text-subtle">{p.role}</p>
                    </div>
                    <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.1em] text-sage">
                      {isSeated ? 'SEATED' : '…'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <Button kind="line" onClick={() => skipAssembly()} className="mt-5 w-full">
            <FastForward size={14} /> Skip convening animation
          </Button>
        </aside>
      </div>
    </div>
  );
}
