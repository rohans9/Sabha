/** Intros v2: Side-by-side spotlight stage — glowing table left, editorial speaker dossier right. */
import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, FastForward, Play, Square } from 'lucide-react';
import { nextIntro, setIntroAuto, showIntro, skipIntros } from '../lib/director';
import { personaColor, personaTint } from '../lib/format';
import { useSession } from '../lib/store';
import { AvatarArt } from '../components/avatars';
import { RoundTable } from '../components/RoundTable';
import { Button, Kbd, Toggle } from '../components/ui';

export function Intros() {
  const s = useSession();
  const persona = s.personas[s.introIndex];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'ArrowRight' || event.key === ' ') {
        event.preventDefault();
        nextIntro();
      } else if (event.key === 'ArrowLeft' && s.introIndex > 0) {
        event.preventDefault();
        showIntro(s.introIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s.introIndex]);

  if (!persona) return null;
  const index = Math.max(0, s.personas.findIndex((p) => p.id === persona.id));
  const isLast = s.introIndex + 1 >= s.personas.length;

  return (
    <div className="stage-bg flex min-h-[calc(100dvh-3.75rem)] items-center">
      <div className="mx-auto grid w-full max-w-[1280px] gap-8 px-4 pb-12 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_430px] lg:items-center">
        {/* Left Amphitheater */}
        <div className="flex flex-col items-center">
          <RoundTable
            compact
            center={
              <span className="font-mono-num inline-flex items-center rounded-full border border-line bg-raised/90 px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
                Seat 0{s.introIndex + 1} / 0{s.personas.length}
              </span>
            }
          />
          <div className="mt-2 flex items-center gap-1.5">
            {s.personas.map((p, i) => (
              <button
                key={p.id}
                onClick={() => showIntro(i)}
                aria-label={`Jump to ${p.name}`}
                className={`h-1.5 cursor-pointer rounded-full transition-all ${
                  i === s.introIndex ? 'w-7 bg-vermilion' : 'w-2 bg-line-strong hover:bg-subtle'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Right Editorial Speaker Dossier */}
        <article
          key={persona.id}
          className="card animate-rise rounded-[26px] p-6 sm:p-7"
          style={{ borderTop: `3px solid ${personaColor(index)}` }}
        >
          <div className="flex items-center gap-3.5">
            <AvatarArt
              avatarId={s.avatarIds[persona.id] ?? 'a01'}
              background={personaTint(index)}
              className="h-14 w-14 shrink-0 ring-1 ring-line-strong"
            />
            <div className="min-w-0">
              <p className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
                Member 0{s.introIndex + 1} · Intro
              </p>
              <h1 className="font-display text-[32px] leading-none text-ink">{persona.name}</h1>
              <p className="mt-1 truncate text-[13px] text-muted">{persona.role}</p>
            </div>
          </div>

          <blockquote className="mt-5 font-display text-[23px] italic leading-[1.3] text-ink">
            “{s.introLocalized[persona.id] ?? persona.intro}”
          </blockquote>

          <div className="mt-5 space-y-2.5 border-t border-line pt-4 text-[12.5px]">
            <p className="text-muted">
              <span className="font-mono-num mr-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-subtle">
                Stake
              </span>
              {persona.priority}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Button kind="line" onClick={() => showIntro(s.introIndex - 1)} disabled={s.introIndex === 0} aria-label="Previous">
              <ChevronLeft size={15} />
            </Button>
            <Button onClick={() => nextIntro()} className="flex-1">
              {isLast ? 'Lock seats & review' : 'Next member'}
              <ChevronRight size={15} />
            </Button>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <Toggle on={s.introAuto} onClick={() => setIntroAuto(!s.introAuto)}>
              {s.introAuto ? <Square size={11} /> : <Play size={11} />}
              Auto
            </Toggle>
            <span className="hidden items-center gap-1 text-[11px] text-subtle sm:inline-flex">
              <Kbd>←</Kbd> <Kbd>→</Kbd>
            </span>
            <Button kind="ghost" onClick={() => skipIntros()} className="px-2 text-[12px]">
              <FastForward size={13} /> Skip all
            </Button>
          </div>
        </article>
      </div>
    </div>
  );
}
