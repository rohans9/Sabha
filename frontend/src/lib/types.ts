/** Wire types. These mirror `backend/app/schemas.py` exactly. */

export type Tone = 'neutral' | 'happy' | 'sad' | 'angry' | 'fear' | 'confused' | 'whisper' | 'shout';
export type Phase = 'opening' | 'r1' | 'r2' | 'ack' | 'followup';

export interface Option {
  id: string;
  label: string;
  short: string;
}

export interface Voice {
  id: string;
  label: string;
  archetype: string;
}

export interface Persona {
  id: string;
  name: string;
  role: string;
  priority: string;
  change_condition: string;
  intro: string;
  gender?: string;
  voice: Voice;
  lean_option?: string | null;
}

export interface Turn {
  id: string;
  phase: Phase;
  speaker_id: string;
  target_id: string | null;
  text: string;
  quote?: string | null;
  tone?: Tone;
}

export interface Answer {
  question: string;
  text: string;
}

/** One Prism scoring pass over the whole table. */
export interface Wave {
  id: string;
  label: string;
  after_turn_id: string | null;
  stances: Record<string, Record<string, number>>;
  quote?: string | null;
  tone?: Tone | null;
}

export interface Checkin {
  asked_by: string | null;
  question: string;
  options: { id: string; label: string }[];
}

export interface Verdict {
  headline: string;
  conclusion: string;
  agreements: string[];
  disagreements: { between: string[]; topic: string; detail: string }[];
  next_steps: string[];
}

export interface PersonaDraft {
  name: string;
  role: string;
  priority: string;
  change_condition: string;
  intro: string;
  gender?: string;
  voice_archetype: string;
  lean?: string;
}

export interface Context {
  dilemma: string;
  title: string;
  options: Option[];
  personas: Persona[];
  answer: Answer | null;
}

export interface Health {
  mock: boolean;
  has_key: boolean;
  client_key?: boolean;
  needs_key?: boolean;
  services?: Record<string, { ok: boolean; ms: number; note: string }>;
  tts_preferred?: string;
  engine?: string;
  error?: string;
}

export interface Followup {
  kind: 'whatif' | 'callon';
  question: string;
  turn: Turn;
  wave: Wave;
  /** The turn in the session's spoken language, once translated. */
  localized?: string | null;
}
