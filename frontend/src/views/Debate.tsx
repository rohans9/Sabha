/** Debate v2: Broadcast Command Room — stage + caption dock left, tabbed telemetry/transcript right, floating transport bar. */
import { useEffect, useState } from 'react';
import {
  Activity,
  ChevronRight,
  Gavel,
  Hourglass,
  MessageSquareText,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { CheckinCard } from '../components/CheckinCard';
import { Dots, Kbd, Spinner, Toggle } from '../components/ui';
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
import { personaColor, personaTint } from '../lib/format';
import { langName } from '../lib/lang';
import { useSession } from '../lib/store';
import { twMerge } from '../components/tw';

function TableCenterStatus() {
  const s = useSession();
  const checkinLive = s.checkinState === 'asking' || s.checkinState === 'submitting';
  const slot = s.slots[s.reveal];

  if (checkinLive) {
    return (
      <div className="text-center">
        <span className="font-mono-num inline-flex items-center rounded-full border border-vermilion/50 bg-raised/92 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-vermilion">
          Awaiting you
        </span>
      </div>
    );
  }
  if (s.checkinState === 'answered' && slot?.phase !== 'r2') {
    return (
      <div className="text-center">
        <span className="font-mono-num inline-flex items-center rounded-full border border-sage/50 bg-raised/92 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-sage">
          Re-scored
        </span>
      </div>
    );
  }
  if (!slot) return null;

  const speaker = s.personas.find((p) => p.id === slot.speakerId);
  const target = s.personas.find((p) => p.id === slot.targetId);
  const phaseLabel = slot.phase === 'opening' ? 'OPENING' : slot.phase === 'r1' ? 'ROUND 1' : 'ROUND 2';

  return (
    <div className="text-center">
      <div className="inline-flex flex-col items-center rounded-2xl border border-line-strong bg-raised/90 px-3.5 py-1.5 backdrop-blur-sm">
        <span className="font-mono-num text-[9.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
          {phaseLabel} · {String(Math.max(1, s.reveal + 1)).padStart(2, '0')} / {String(Math.max(1, s.slots.length)).padStart(2, '0')}
        </span>
        {speaker && (
          <span className="mt-0.5 text-[12px] font-semibold text-ink">
            {speaker.name}
            {slot.phase !== 'opening' && target ? (
              <span className="font-normal text-vermilion-deep"> → {target.name}</span>
            ) : null}
          </span>
        )}
      </div>
    </div>
  );
}

function BroadcastCaptionCard() {
  const s = useSession();
  const slot = s.slots[s.reveal];
  if (!slot) return null;
  const speakerIndex = Math.max(0, s.personas.findIndex((p) => p.id === slot.speakerId));
  const speaker = s.personas[speakerIndex];
  const target = s.personas.find((p) => p.id === slot.targetId);
  const tone = slot.wave?.tone ?? slot.tone;
  const spoken = slot.localized ?? slot.text;
  const awaitingTranslation = s.lang !== 'en-IN' && slot.status === 'streaming' && !spoken;

  return (
    <article
      key={slot.id}
      className="card animate-rise w-full rounded-[22px] p-5 sm:p-6"
      style={{ borderLeft: `4px solid ${personaColor(speakerIndex)}` }}
    >
      <header className="flex flex-wrap items-center gap-3">
        <AvatarArt
          avatarId={s.avatarIds[slot.speakerId ?? ''] ?? 'a01'}
          background={personaTint(speakerIndex)}
          className="h-10 w-10 shrink-0 ring-1 ring-line-strong"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-[24px] leading-none text-ink">
              {speaker?.name ?? 'Next seat'}
            </span>
            {slot.phase !== 'opening' && target && (
              <span className="font-mono-num rounded-md border border-line bg-sunken/70 px-2 py-0.5 text-[10.5px] text-muted">
                → {target.name}
              </span>
            )}
            {tone !== 'neutral' && (
              <span className="rounded-md bg-vermilion-soft px-2 py-0.5 text-[10.5px] font-semibold capitalize text-vermilion-deep">
                {tone}
              </span>
            )}
          </div>
          {speaker?.role && <p className="mt-1 truncate text-[12px] text-subtle">{speaker.role}</p>}
        </div>

        {s.speakingId === slot.id && (
          <span className="ml-auto flex items-center gap-1 text-vermilion" aria-label="Speaking">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="voice-bar" />
            ))}
          </span>
        )}
      </header>

      {target && slot.quote && (
        <blockquote className="mt-3.5 rounded-r-xl border-l-2 border-vermilion/70 bg-sunken/50 px-3.5 py-2 font-display text-[17px] italic leading-snug text-muted">
          “{slot.quote}”
        </blockquote>
      )}

      {slot.status === 'pending' && (
        <p className="mt-4 flex items-center gap-2 text-[14px] text-muted">
          <Dots /> Gathering a thought…
        </p>
      )}
      {awaitingTranslation && (
        <p className="mt-4 flex items-center gap-2 text-[14px] text-muted">
          <Dots /> Translating to {langName(s.lang)}…
        </p>
      )}
      {slot.status === 'streaming' && !awaitingTranslation && (
        <p className="mt-4 whitespace-pre-wrap text-[15.5px] leading-relaxed text-ink">
          {spoken}
          <span className="animate-pulse text-vermilion">▍</span>
        </p>
      )}
      {slot.status === 'ready' && (
        <p className="mt-4 text-[15.5px] leading-relaxed text-ink">{spoken}</p>
      )}
      {slot.status === 'failed' && (
        <div className="mt-4 flex flex-wrap items-center gap-2.5 text-[13px] text-vermilion-deep">
          <span>{slot.error ?? 'Could not finish this turn.'}</span>
          <button
            onClick={() => retryTurn()}
            className="cursor-pointer rounded-full border border-line-strong bg-raised px-3 py-1 text-[12px] font-medium text-ink hover:bg-sunken"
          >
            <RotateCcw size={12} className="mr-1 inline" /> Retry
          </button>
        </div>
      )}

      {slot.status === 'ready' && slot.wave && (
        <footer className="font-mono-num mt-4 flex items-center justify-between border-t border-line pt-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
          <span>Prism receipt · {slot.wave.label}</span>
          {s.lang !== 'en-IN' && (
            <span className="normal-case font-medium text-vermilion-deep">{langName(s.lang)}</span>
          )}
        </footer>
      )}
    </article>
  );
}

export function Debate() {
  const s = useSession();
  const [railTab, setRailTab] = useState<'meter' | 'transcript'>('meter');
  const last = s.slots.at(-1);
  const atEnd = !!last && s.reveal === s.slots.length - 1 && last.phase === 'r2';
  const current = s.slots[s.reveal];
  const checkinLive = s.checkinState === 'asking' || s.checkinState === 'submitting';
  const audioKey = s.audioStatus[current?.id ?? ''];
  const speaking = s.speakingId === current?.id && s.speakingId !== null;
  const round2Planned = s.slots.some((slot) => slot.phase === 'r2');
  const entryCount = s.slots
    .slice(0, s.reveal + 1)
    .filter((slot) => slot.status !== 'pending' || slot.id === s.slots[s.reveal]?.id).length;

  const main = (() => {
    if (s.checkinState === 'answered' && !round2Planned) {
      return { label: 'Begin round two', run: () => startRound2(), icon: <ChevronRight size={16} /> };
    }
    if (atEnd) {
      return { label: 'Hear the verdict', run: () => void goVerdict(), icon: <Gavel size={15} /> };
    }
    return { label: 'Next speaker', run: () => void revealNext(), icon: <ChevronRight size={16} /> };
  })();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (checkinLive) return;
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLButtonElement
      ) {
        return;
      }
      if (event.key === 'ArrowRight' || event.key === ' ') {
        event.preventDefault();
        main.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [checkinLive, main]);

  const progressPct = s.slots.length > 0 ? Math.min(100, Math.round(((s.reveal + 1) / s.slots.length) * 100)) : 0;

  return (
    <div className="stage-bg min-h-[calc(100dvh-3.5rem)]">
      <div className="mx-auto grid w-full max-w-[1320px] gap-6 px-4 pb-28 pt-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        {/* LEFT BROADCAST STAGE */}
        <div className="flex flex-col items-center">
          <RoundTable compact center={<TableCenterStatus />} />

          <div className="mt-2 w-full max-w-[700px]">
            {checkinLive || (s.checkinState === 'answered' && !round2Planned) ? (
              <CheckinCard />
            ) : (
              <BroadcastCaptionCard />
            )}
          </div>
        </div>

        {/* RIGHT STUDIO RAIL WITH TAB SWITCHER */}
        <aside className="flex min-h-0 flex-col gap-3 lg:sticky lg:top-[4.5rem] lg:h-[calc(100dvh-9.5rem)]">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-sunken/70 p-1">
            <button
              onClick={() => setRailTab('meter')}
              className={twMerge(
                'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-semibold transition-all',
                railTab === 'meter'
                  ? 'bg-raised text-ink shadow-xs ring-1 ring-line'
                  : 'text-muted hover:text-ink',
              )}
            >
              <Activity size={14} className={railTab === 'meter' ? 'text-vermilion' : ''} />
              Live Meter
            </button>
            <button
              onClick={() => setRailTab('transcript')}
              className={twMerge(
                'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-semibold transition-all',
                railTab === 'transcript'
                  ? 'bg-raised text-ink shadow-xs ring-1 ring-line'
                  : 'text-muted hover:text-ink',
              )}
            >
              <MessageSquareText size={14} className={railTab === 'transcript' ? 'text-vermilion' : ''} />
              Transcript
              <span className="font-mono-num rounded bg-sunken px-1.5 py-px text-[10px] text-subtle">
                {entryCount}
              </span>
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {railTab === 'meter' ? <StanceMeter /> : <Transcript />}
          </div>
        </aside>
      </div>

      {/* FLOATING BOTTOM TRANSPORT BAR */}
      <div className="fixed inset-x-0 bottom-4 z-20 flex justify-center px-4 pointer-events-none">
        <div className="card-float pointer-events-auto flex w-full max-w-[820px] flex-wrap items-center gap-3 rounded-2xl px-4 py-2.5">
          <div className="flex min-w-[140px] flex-1 items-center gap-3">
            <span className="font-mono-num text-[11px] font-semibold text-muted">
              {String(Math.max(1, s.reveal + 1)).padStart(2, '0')}/{String(Math.max(1, s.slots.length)).padStart(2, '0')}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
              <div
                className="h-full rounded-full bg-vermilion transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {s.checkinState === 'idle' && current?.phase === 'r1' && (
              <button
                onClick={() => skipToCheckin()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-sunken/60 px-3 text-[12px] font-medium text-muted hover:text-ink"
              >
                <Hourglass size={13} /> Skip to you
              </button>
            )}

            {s.voiceOn && !s.autoPlay && current?.status === 'ready' && s.checkinState !== 'asking' && (
              <button
                onClick={() => (speaking ? stopSpeech() : void speakRevealed(s.reveal, audioKey === 'failed'))}
                className={twMerge(
                  'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium',
                  speaking
                    ? 'border-vermilion bg-vermilion-soft text-vermilion-deep'
                    : 'border-line bg-sunken/60 text-muted hover:text-ink',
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
                {speaking ? 'Stop' : audioKey === 'failed' ? 'Retry' : 'Listen'}
              </button>
            )}

            <Toggle on={s.autoPlay} onClick={() => setAutoPlay(!s.autoPlay)}>
              {s.autoPlay ? <Square size={11} /> : <Play size={11} />}
              Auto
            </Toggle>

            {!checkinLive && (
              <button
                onClick={main.run}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-vermilion px-5 text-[13.5px] font-semibold text-white shadow-[var(--shadow-btn)] transition-all hover:bg-vermilion-deep"
              >
                {main.label}
                {main.icon}
              </button>
            )}

            {!checkinLive && (
              <span className="hidden items-center sm:inline-flex">
                <Kbd>Space</Kbd>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
