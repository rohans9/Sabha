/** Session state. The async logic that drives it lives in director.ts. */
import { create } from 'zustand';
import { AVATARS, pickAvatarIds } from '../components/avatars';
import type {
  Answer,
  Checkin,
  Followup,
  Option,
  Persona,
  Phase,
  Tone,
  Verdict,
  Wave,
} from './types';

export type View = 'intake' | 'assembling' | 'intros' | 'council' | 'debate' | 'verdict';
export type SlotStatus = 'pending' | 'streaming' | 'ready' | 'failed';
export type Engine = 'unknown' | 'mock' | 'pro' | 'flash' | 'text';
export type CheckinState = 'idle' | 'loading' | 'asking' | 'submitting' | 'answered' | 'skipped';

/** One speaking turn in the debate plan. Slots are generated ahead of the reveal cursor. */
export interface Slot {
  id: string;
  phase: Phase;
  speakerId: string | null;
  targetId: string | null;
  text: string;
  /** The turn in the session's spoken language, once translated. */
  localized: string | null;
  quote: string | null;
  tone: Tone;
  status: SlotStatus;
  wave: Wave | null;
  error: string | null;
  /** Bumped whenever generation restarts, so stale stream events are ignored. */
  token: number;
}

export interface SessionState {
  view: View;
  dilemma: string;
  title: string;
  options: Option[];
  personas: Persona[];
  avatarIds: Record<string, string>;
  baseline: Wave | null;

  seated: number;
  assemblyStatus: string;
  assemblySkip: boolean;

  introIndex: number;
  introAuto: boolean;

  slots: Slot[];
  /** Index of the turn on screen; -1 before the first turn. */
  reveal: number;
  /** The session's spoken language, detected from the dilemma. */
  lang: string;
  /** The dilemma translated to English — what the council debates internally. */
  dilemmaEn: string;
  /** Whether Bulbul can voice `lang` natively (else voice stays English). */
  speechNative: boolean;
  /** Intros in the session language, keyed by persona id. */
  introLocalized: Record<string, string>;
  checkin: Checkin | null;
  /** The check-in question and options in the session language. */
  checkinLocalized: { question: string; options: { id: string; label: string }[] } | null;
  checkinState: CheckinState;
  answer: Answer | null;
  ack: { turn: import('./types').Turn; wave: Wave; localized?: string | null } | null;
  verdict: Verdict | null;
  /** Verdict fields in the session language, when translated. */
  verdictLocalized: Partial<Verdict> | null;
  verdictState: 'idle' | 'loading' | 'ready' | 'failed';
  followups: Followup[];
  followupBusy: boolean;
  checkedSteps: Record<number, boolean>;

  autoPlay: boolean;
  voiceOn: boolean;
  engine: Engine;
  speakingId: string | null;
  /** Speech clip state per turn/intro id. */
  audioStatus: Record<string, 'loading' | 'ready' | 'failed'>;

  /** Bring-your-own-key state. Survives `reset()` — the key lives in localStorage. */
  keyPanel: boolean;
  keyStatus: 'unknown' | 'checking' | 'valid' | 'invalid' | 'needed';

  busy: boolean;
  error: string | null;
  traceFor: string | null;

  set: (patch: Partial<SessionState>) => void;
  patchSlot: (index: number, patch: Partial<Slot>) => void;
  setAudio: (key: string, status: 'loading' | 'ready' | 'failed') => void;
  reset: () => void;
}

const fresh = () =>
  ({
    view: 'intake' as View,
    dilemma: '',
    title: '',
    options: [] as Option[],
    personas: [] as Persona[],
    avatarIds: {},
    baseline: null as Wave | null,
    seated: 0,
    assemblyStatus: 'Reading your dilemma…',
    assemblySkip: false,
    introIndex: 0,
    introAuto: false,
    slots: [] as Slot[],
    reveal: -1,
    lang: 'en-IN',
    dilemmaEn: '',
    speechNative: true,
    introLocalized: {},
    checkin: null as Checkin | null,
    checkinLocalized: null,
    checkinState: 'idle' as CheckinState,
    answer: null as Answer | null,
    ack: null,
    verdict: null as Verdict | null,
    verdictLocalized: null,
    verdictState: 'idle' as const,
    followups: [] as Followup[],
    followupBusy: false,
    checkedSteps: {},
    busy: false,
    error: null as string | null,
    traceFor: null as string | null,
  }) satisfies Partial<SessionState>;

export const useSession = create<SessionState>()((set, get) => ({
  ...fresh(),
  autoPlay: false,
  voiceOn: false,
  engine: 'unknown' as Engine,
  speakingId: null,
  audioStatus: {},

  keyPanel: false,
  keyStatus: 'unknown' as 'unknown' | 'checking' | 'valid' | 'invalid' | 'needed',

  set: (patch) => set(patch),
  patchSlot: (index, patch) => {
    const slot = get().slots[index];
    if (!slot) return;
    const slots = get().slots.slice();
    slots[index] = { ...slot, ...patch };
    set({ slots });
  },
  setAudio: (key, status) => set({ audioStatus: { ...get().audioStatus, [key]: status } }),
  reset: () => set({ ...fresh(), autoPlay: false, speakingId: null, audioStatus: {} }),
}));

export const makeSlot = (id: string, phase: Phase, speakerId: string | null = null): Slot => ({
  id,
  phase,
  speakerId,
  targetId: null,
  text: '',
  localized: null,
  quote: null,
  tone: 'neutral',
  status: 'pending',
  wave: null,
  error: null,
  token: 0,
});

/** Choose avatars for a freshly assembled or grown roster, never repeating within a session
 * and always matching each member's presentation, so names, faces and voices agree.
 * The shuffle salt is per council, so no two tables look alike. */
export function assignAvatars(personas: Persona[], existing: Record<string, string>): Record<string, string> {
  const used = new Set(Object.values(existing));
  const pool = pickAvatarIds(14, Math.floor(Math.random() * 1e9));
  const byGender = (g: string) => (g ? pool.filter((id) => AVATARS.find((a) => a.id === id)?.gender === g) : pool);
  const out = { ...existing };
  const nextFrom = (candidates: string[]): string => {
    const free = candidates.filter((id) => !used.has(id));
    const fallback = pool.filter((id) => !used.has(id));
    const pick = free[0] ?? fallback[0] ?? pool[0];
    used.add(pick);
    return pick;
  };
  for (const persona of personas) {
    if (!out[persona.id]) out[persona.id] = nextFrom(byGender(persona.gender ?? ''));
  }
  return out;
}
