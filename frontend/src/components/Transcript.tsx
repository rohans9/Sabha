/** The running record: revealed turns, target quotes, and clickable shift receipts. */
import { useEffect, useRef } from 'react';
import { MessageSquare } from 'lucide-react';
import { AvatarArt } from './avatars';
import { optionColor, personaColor, personaTint, shiftsBetween, signed } from '../lib/format';
import { wavesUpTo } from '../lib/selectors';
import { retryTurn } from '../lib/director';
import { useSession } from '../lib/store';

const PHASE_CHIP: Record<string, string> = { opening: 'Opening', r1: 'Round 1', r2: 'Round 2' };

function ShiftPills({ slotIndex }: { slotIndex: number }) {
  const s = useSession();
  const slot = s.slots[slotIndex];
  if (!slot?.wave) return null;
  const waves = wavesUpTo(s, slotIndex);
  const shifts = shiftsBetween(waves.at(-2), waves.at(-1), s.options);
  if (!shifts.length) return null;
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2">
      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">
        {slot.wave.label}
      </span>
      {shifts.map((shift) => {
        const index = Math.max(0, s.personas.findIndex((p) => p.id === shift.personaId));
        const persona = s.personas[index];
        return (
          <button
            key={`${shift.personaId}:${shift.option.id}`}
            onClick={() => useSession.getState().set({ traceFor: shift.personaId })}
            className="tnum cursor-pointer rounded-full border border-line-strong bg-raised px-2 py-px text-[10.5px] font-medium transition-colors hover:border-vermilion/60"
            title={`${persona?.name} moved after this — see the trace`}
          >
            <span className="font-semibold" style={{ color: personaColor(index) }}>
              {persona?.name}
            </span>{' '}
            <span
              className="font-bold"
              style={{
                color: optionColor(
                  s.options.findIndex((o) => o.id === shift.option.id),
                  s.options.length,
                ),
              }}
            >
              {signed(shift.delta)}%
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Entry({ slotIndex, isCurrent }: { slotIndex: number; isCurrent: boolean }) {
  const s = useSession();
  const slot = s.slots[slotIndex];
  if (!slot) return null;
  const speakerIndex = Math.max(0, s.personas.findIndex((p) => p.id === slot.speakerId));
  const speaker = s.personas[speakerIndex];
  const target = s.personas.find((p) => p.id === slot.targetId);
  const streaming = slot.status === 'streaming';
  const tone = slot.wave?.tone ?? slot.tone;

  return (
    <article
      className={`animate-rise rounded-xl border p-3 transition-colors ${
        isCurrent
          ? 'border-vermilion/40 bg-vermilion-soft/20'
          : 'border-line bg-raised shadow-2xs'
      }`}
      style={{ borderLeft: `3px solid ${personaColor(speakerIndex)}` }}
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <AvatarArt
          avatarId={s.avatarIds[slot.speakerId ?? ''] ?? 'a01'}
          background={personaTint(speakerIndex)}
          className="h-5 w-5 shrink-0"
        />
        <button
          onClick={() => useSession.getState().set({ traceFor: slot.speakerId })}
          className="cursor-pointer text-[13px] font-semibold text-ink hover:text-vermilion-deep"
        >
          {speaker?.name ?? '…'}
        </button>
        <span className="rounded-full bg-sunken px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.08em] text-muted">
          {PHASE_CHIP[slot.phase] ?? slot.phase}
        </span>
        {target && (
          <span className="text-[11px] text-subtle" title="This reply was aimed at their argument">
            → {target.name}
          </span>
        )}
        {tone && tone !== 'neutral' && (
          <span className="rounded-full bg-vermilion-soft px-1.5 py-px text-[10px] font-medium capitalize text-vermilion-deep">
            {tone}
          </span>
        )}
        {isCurrent && (
          <span className="ml-auto rounded-full bg-vermilion/15 px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.08em] text-vermilion-deep">
            Live
          </span>
        )}
      </header>

      {slot.quote && (
        <p className="mt-1.5 line-clamp-2 border-l-2 border-line-strong pl-2 text-[11.5px] italic text-subtle">
          answering: “{slot.quote}”
        </p>
      )}

      {slot.status === 'failed' ? (
        <div className="mt-2 flex items-center gap-2 text-[12.5px] text-vermilion-deep">
          <span>{slot.error ?? 'They could not finish their thought.'}</span>
          <button
            onClick={() => retryTurn()}
            className="cursor-pointer rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-ink hover:bg-sunken"
          >
            Try again
          </button>
        </div>
      ) : (
        <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink/90">
          {slot.localized ?? slot.text}
          {streaming && <span className="animate-pulse text-vermilion">▍</span>}
        </p>
      )}

      <ShiftPills slotIndex={slotIndex} />
    </article>
  );
}

export function Transcript() {
  const s = useSession();
  const scroller = useRef<HTMLDivElement>(null);
  const ack = s.ack;
  const revealed = s.slots
    .slice(0, s.reveal + 1)
    .filter((slot) => slot.status !== 'pending' || slot.id === s.slots[s.reveal]?.id);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [s.reveal, s.checkinState, ack]);

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
          Transcript
        </h2>
        <span className="tnum text-[11px] text-subtle">
          {revealed.length} {revealed.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <div ref={scroller} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
        {revealed.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center">
            <MessageSquare size={18} className="text-subtle opacity-60" />
            <p className="mt-2 text-[12.5px] text-muted">The room is quiet.</p>
            <p className="mt-0.5 text-[11.5px] text-subtle">Opening statements will appear here as they’re spoken.</p>
          </div>
        )}

        {revealed.map((slot, i) => (
          <Entry
            key={slot.id}
            slotIndex={i}
            isCurrent={i === s.reveal && s.checkinState !== 'asking' && s.checkinState !== 'answered'}
          />
        ))}

        {ack && (
          <article className="animate-rise rounded-xl border border-vermilion/40 bg-vermilion-soft/50 p-3">
            <header className="flex items-center gap-2">
              <AvatarArt
                avatarId={s.avatarIds[ack.turn.speaker_id] ?? 'a01'}
                background={personaTint(Math.max(0, s.personas.findIndex((p) => p.id === ack.turn.speaker_id)))}
                className="h-5 w-5 shrink-0"
              />
              <span className="text-[13px] font-semibold text-vermilion-deep">
                {s.personas.find((p) => p.id === ack.turn.speaker_id)?.name}
              </span>
              <span className="text-[11px] text-subtle">acknowledged your answer</span>
            </header>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink">{ack.localized ?? ack.turn.text}</p>
            <div className="mt-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">
              {ack.wave.label} · positions re-scored
            </div>
          </article>
        )}

        {s.checkinState === 'asking' && (
          <p className="rounded-xl border border-dashed border-vermilion/40 bg-vermilion-soft/30 px-3 py-2 text-center text-[12px] font-medium text-vermilion-deep">
            The council is waiting on you before round two…
          </p>
        )}
      </div>
    </section>
  );
}
