/** The debate: openings, two rounds of replies with speaking arcs, the live meter, and the check-in. */
import { ChevronRight, Gavel, Hourglass, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { CheckinCard } from '../components/CheckinCard';
import { Dots, Spinner, Toggle } from '../components/ui';
import { AvatarArt } from '../components/avatars';
import { RoundTable } from '../components/RoundTable';
import { StanceMeter } from '../components/StanceMeter';
import { Transcript } from '../components/Transcript';
import {
  goVerdict,
  revealNext,
  retryTurn,
  setAutoPlay,
  skipToCheckin,
  speakRevealed,
  startRound2,
  stopSpeech,
} from '../lib/director';
import { personaTint } from '../lib/format';
import { langName } from '../lib/lang';
import { useSession } from '../lib/store';
import { twMerge } from '../components/tw';

/** The card on the table: the turn being watched right now. */
function SpeechCard() {
  const s = useSession();
  const slot = s.slots[s.reveal];
  if (!slot) return null;
  const speakerIndex = s.personas.findIndex((p) => p.id === slot.speakerId);
  const speaker = s.personas[speakerIndex];
  const target = s.personas.find((p) => p.id === slot.targetId);
  const tone = slot.wave?.tone ?? slot.tone;
  const spoken = slot.localized ?? slot.text;
  const awaitingTranslation = s.lang !== 'en-IN' && slot.status === 'streaming' && !spoken;

  return (
    <div className="card animate-rise rounded-2xl p-4" key={slot.id}>
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <AvatarArt avatarId={s.avatarIds[slot.speakerId ?? ''] ?? 'a01'} background={personaTint(Math.max(0, speakerIndex))} className="h-7 w-7 shrink-0" />
        <span className="text-[14px] font-semibold text-ink">{speaker?.name ?? 'The next seat'}</span>
        {slot.phase !== 'opening' && target && (
          <span className="text-[11.5px] text-subtle">
            → {target.name}
          </span>
        )}
        {tone !== 'neutral' && (
          <span className="rounded-full bg-vermilion-soft px-1.5 py-px text-[10px] font-medium capitalize text-vermilion-deep">{tone}</span>
        )}
        {s.speakingId === slot.id && (
          <span className="ml-auto flex items-center gap-1 text-vermilion" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="voice-bar" />
            ))}
          </span>
        )}
      </header>

      {target && slot.quote && (
        <p className="mt-2 line-clamp-2 border-l-2 border-vermilion/50 pl-2 text-[11.5px] italic text-subtle">“{slot.quote}”</p>
      )}

      {slot.status === 'pending' && (
        <p className="mt-3 flex items-center gap-2 text-[12.5px] text-muted">
          <Dots /> gathering a thought…
        </p>
      )}
      {awaitingTranslation && (
        <p className="mt-3 flex items-center gap-2 text-[12.5px] text-muted">
          <Dots /> thinking in {langName(s.lang)}…
        </p>
      )}
      {slot.status === 'streaming' && !awaitingTranslation && (
        <p className="mt-2.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink">
          {spoken}
          <span className="animate-pulse text-vermilion">▍</span>
        </p>
      )}
      {slot.status === 'ready' && <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink">{spoken}</p>}
      {slot.status === 'failed' && (
        <div className="mt-2.5 flex items-center gap-2 text-[12.5px] text-vermilion-deep">
          <span>{slot.error ?? 'They could not finish their thought.'}</span>
          <button onClick={() => retryTurn()} className="rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-ink hover:bg-sunken">
            <RotateCcw size={11} className="mr-1 inline" /> Try again
          </button>
        </div>
      )}

      {slot.status === 'ready' && slot.wave && (
        <footer className="mt-2.5 border-t border-line pt-2 text-[10.5px] uppercase tracking-[0.1em] text-subtle">
          Prism · {slot.wave.label}
          {s.lang !== 'en-IN' && <span className="ml-1.5 normal-case text-vermilion-deep">{langName(s.lang)}</span>}
        </footer>
      )}
    </div>
  );
}

export function Debate() {
  const s = useSession();
  const last = s.slots.at(-1);
  const atEnd = !!last && s.reveal === s.slots.length - 1 && last.phase === 'r2';
  const current = s.slots[s.reveal];
  const checkinLive = s.checkinState === 'asking' || s.checkinState === 'submitting';
  const audioKey = s.audioStatus[current?.id ?? ''];
  const speaking = s.speakingId === current?.id && s.speakingId !== null;

  const primary = () => {
    const round2Planned = s.slots.some((slot) => slot.phase === 'r2');
    if (s.checkinState === 'answered' && !round2Planned) return { label: 'Begin round two', run: () => startRound2(), icon: <ChevronRight size={15} /> };
    if (atEnd) return { label: 'Hear the verdict', run: () => void goVerdict(), icon: <Gavel size={15} /> };
    return { label: 'Next speaker', run: () => void revealNext(), icon: <ChevronRight size={15} /> };
  };
  const main = primary();

  return (
    <div className="mx-auto grid w-full max-w-[1200px] gap-6 px-4 pb-10 pt-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col items-center">
        <RoundTable center={checkinLive || s.checkinState === 'answered' ? <CheckinCard /> : <SpeechCard />} />
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {s.checkinState !== 'asking' && s.checkinState !== 'submitting' && (
            <button
              onClick={main.run}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-vermilion px-5 text-[13.5px] font-medium text-white transition-colors hover:bg-vermilion-deep"
            >
              {main.icon}
              {main.label}
            </button>
          )}

          {s.checkinState === 'idle' && current?.phase === 'r1' && (
            <button
              onClick={() => skipToCheckin()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
              title="Take the remaining replies as read and go straight to the council's question for you"
            >
              <Hourglass size={13} /> Skip to check-in
            </button>
          )}

          {s.voiceOn && !s.autoPlay && current?.status === 'ready' && s.checkinState !== 'asking' && (
            <button
              onClick={() => (speaking ? stopSpeech() : void speakRevealed(s.reveal, audioKey === 'failed'))}
              title={speaking ? 'Stop reading' : 'Read this turn aloud'}
              className={twMerge(
                'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors',
                speaking ? 'border-vermilion bg-vermilion-soft text-vermilion-deep' : 'border-line text-muted hover:text-ink',
              )}
            >
              {audioKey === 'loading' ? (
                <Spinner />
              ) : speaking ? (
                <Square size={12} />
              ) : audioKey === 'failed' ? (
                <RotateCcw size={12} />
              ) : (
                <Volume2 size={14} />
              )}
              {speaking ? 'Stop' : audioKey === 'failed' ? 'Retry voice' : 'Listen'}
            </button>
          )}

          <Toggle on={s.autoPlay} onClick={() => setAutoPlay(!s.autoPlay)} title="Let the debate run itself">
            {s.autoPlay ? <Square size={12} /> : <Play size={12} />}
            Auto-Play
          </Toggle>
        </div>
        {s.autoPlay && s.checkinState !== 'asking' && (
          <p className="mt-2 text-[11.5px] text-subtle">
            {s.voiceOn ? 'Playing with voice — the table advances when each line finishes.' : 'Silent run — the table advances as each line is read.'}
          </p>
        )}
      </div>

      <aside className="flex min-h-0 flex-col gap-4 lg:h-[calc(100dvh-6.5rem)]">
        <StanceMeter />
        <Transcript />
      </aside>
    </div>
  );
}
