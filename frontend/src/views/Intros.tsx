/** Introductions: one member at a time, in their own voice — Next, Auto, or Skip. */
import { ChevronLeft, ChevronRight, FastForward, Play, Square } from 'lucide-react';
import { nextIntro, setIntroAuto, showIntro, skipIntros } from '../lib/director';
import { personaTint } from '../lib/format';
import { useSession } from '../lib/store';
import { AvatarArt } from '../components/avatars';
import { RoundTable } from '../components/RoundTable';
import { Button, Toggle } from '../components/ui';

export function Intros() {
  const s = useSession();
  const persona = s.personas[s.introIndex];
  if (!persona) return null;
  const index = s.personas.findIndex((p) => p.id === persona.id);

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col items-center px-4 pb-10 pt-6">
      <RoundTable
        center={
          <div className="card animate-rise rounded-2xl p-4" key={persona.id}>
            <div className="flex items-center gap-2.5">
              <AvatarArt avatarId={s.avatarIds[persona.id] ?? 'a01'} background={personaTint(Math.max(0, index))} className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <h2 className="font-display text-[16px] font-semibold leading-tight text-ink">{persona.name}</h2>
                <p className="truncate text-[11.5px] text-muted">{persona.role}</p>
              </div>
              <span className="tnum ml-auto shrink-0 text-[11px] text-subtle">
                {s.introIndex + 1}/{s.personas.length}
              </span>
            </div>
            <p className="mt-2.5 text-[13px] leading-relaxed text-ink">{s.introLocalized[persona.id] ?? persona.intro}</p>
          </div>
        }
      />
      <div className="mt-4 flex items-center gap-2">
        <Button kind="line" onClick={() => showIntro(s.introIndex - 1)} disabled={s.introIndex === 0} aria-label="Previous">
          <ChevronLeft size={15} />
        </Button>
        <Button onClick={() => nextIntro()}>
          {s.introIndex + 1 >= s.personas.length ? 'Seat everyone' : 'Next'}
          <ChevronRight size={15} />
        </Button>
        <Toggle on={s.introAuto} onClick={() => setIntroAuto(!s.introAuto)} title="Move through introductions automatically">
          {s.introAuto ? <Square size={12} /> : <Play size={12} />}
          Auto
        </Toggle>
        <Button kind="ghost" onClick={() => skipIntros()}>
          <FastForward size={14} /> Skip all
        </Button>
      </div>
    </div>
  );
}
