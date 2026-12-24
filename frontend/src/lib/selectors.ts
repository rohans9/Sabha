/** Derived views of the session: what the meter should show, and why someone moved. */
import { shiftsBetween, type Shift } from './format';
import type { SessionState } from './store';
import type { Wave } from './types';

/** Every scoring pass up to slot `upto`, in order: the baseline, then one per turn shown. */
export function wavesUpTo(s: SessionState, upto: number): Wave[] {
  const out: Wave[] = [];
  if (s.baseline) out.push(s.baseline);
  let round2Scored = false;
  s.slots.slice(0, Math.max(0, upto + 1)).forEach((slot) => {
    if (!slot.wave) return;
    out.push(slot.wave);
    if (slot.phase === 'r2') round2Scored = true;
  });
  // The re-score after the person's answer is newer than any round-one wave.
  if (s.ack && !round2Scored) out.push(s.ack.wave);
  return out;
}

export const currentWave = (s: SessionState): Wave | null => wavesUpTo(s, s.reveal).at(-1) ?? null;

/** Who moved, and by how much, on the most recent scoring pass. */
export function currentShifts(s: SessionState): Shift[] {
  const list = wavesUpTo(s, s.reveal);
  return shiftsBetween(list.at(-2), list.at(-1), s.options);
}

/** True while a turn is on screen but Prism has not scored it yet. */
export function estimating(s: SessionState): boolean {
  if (s.checkinState === 'submitting') return true;
  const slot = s.slots[s.reveal];
  return !!slot && slot.status === 'ready' && !slot.wave && s.checkinState === 'idle';
}

export interface TraceEvent {
  wave: Wave;
  shift: Shift | null;
  /** The turn this score follows. */
  trigger: { speakerId: string | null; text: string; toThem: boolean } | null;
}

/** One member's changing estimate, with the turn that preceded each change. */
export function traceEvents(s: SessionState, personaId: string, upto = s.reveal): TraceEvent[] {
  const list = wavesUpTo(s, upto);
  return list.map((wave, i) => {
    const shift = i ? (shiftsBetween(list[i - 1], wave, s.options).find((x) => x.personaId === personaId) ?? null) : null;
    const slot = wave.after_turn_id ? s.slots.find((x) => x.id === wave.after_turn_id) : undefined;
    const trigger =
      slot && slot.speakerId
        ? {
            speakerId: slot.speakerId,
            text: slot.targetId === personaId && slot.quote ? `“${slot.quote}”` : slot.text,
            toThem: slot.targetId === personaId,
          }
        : null;
    return { wave, shift, trigger };
  });
}
