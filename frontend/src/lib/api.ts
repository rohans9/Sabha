/** HTTP + SSE client for the Sabha API. */
import type {
  Checkin,
  Context,
  Health,
  Option,
  Persona,
  PersonaDraft,
  Tone,
  Turn,
  Verdict,
  Wave,
} from './types';
import { getKey } from './key';
import { getLang } from './lang';

// In dev the Vite server and FastAPI are on different ports; in the demo the
// backend serves this build, so same-origin.
const BASE = import.meta.env.DEV ? 'http://127.0.0.1:8000' : '';

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 150_000);
  const key = getKey();
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (key) headers['X-Sarvam-Key'] = key;
  headers['X-Sabha-Language'] = getLang();
  try {
    const res = await fetch(BASE + path, { ...init, headers, signal: init.signal ?? controller.signal });
    if (!res.ok) {
      let code = `http_${res.status}`;
      let message = `Request failed (${res.status}).`;
      try {
        const body = await res.json();
        code = body?.error?.code ?? code;
        message = body?.error?.message ?? message;
      } catch {
        /* non-JSON error body */
      }
      throw new ApiError(res.status, code, message);
    }
    return res;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (init.signal?.aborted) throw new ApiError(499, 'aborted', 'Cancelled.');
    throw new ApiError(0, 'offline', 'Could not reach the Sabha server. Is the backend running?');
  } finally {
    clearTimeout(timeout);
  }
}

async function json<T>(path: string, body?: unknown, init: RequestInit = {}): Promise<T> {
  const res = await request(path, {
    ...init,
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return (await res.json()) as T;
}

function turnsUpTo(turns: Turn[], throughId: string | null): Turn[] {
  if (!throughId) return turns;
  const index = turns.findIndex((t) => t.id === throughId);
  return index === -1 ? turns : turns.slice(0, index + 1);
}

export const api = {
  health: () => json<Health>('/api/health'),

  assemble: (dilemma: string) =>
    json<{ title: string; options: Option[]; personas: Persona[] }>('/api/assemble', { dilemma }),

  suggest: (ctx: Context) =>
    json<{ suggestions: PersonaDraft[] }>('/api/suggest', {
      dilemma: ctx.dilemma,
      title: ctx.title,
      options: ctx.options,
      personas: ctx.personas,
    }),

  finalizePersona: (persona: PersonaDraft, ctx: Context) =>
    json<Persona>('/api/persona', {
      persona,
      existing_ids: ctx.personas.map((p) => p.id),
      used_voice_ids: ctx.personas.map((p) => p.voice.id),
    }),

  /** Score the table as it stands after `throughId` (or before any turn). */
  score: (ctx: Context, turns: Turn[], waveId: string, label: string, throughId: string | null) =>
    json<Wave>('/api/score', {
      ...ctx,
      turns: turnsUpTo(turns, throughId),
      wave_id: waveId,
      wave_label: label,
      after_turn_id: throughId,
    }),

  checkin: (ctx: Context, turns: Turn[], stances: Wave['stances']) =>
    json<Checkin>('/api/checkin', { ...ctx, turns, stances }),

  answer: (ctx: Context, turns: Turn[], stances: Wave['stances'], askedBy: string | null) =>
    json<{ reply: Turn; wave: Wave }>('/api/answer', { ...ctx, turns, stances, asked_by: askedBy }),

  verdict: (ctx: Context, turns: Turn[], stances: Wave['stances']) =>
    json<Verdict>('/api/verdict', { ...ctx, turns, stances }),

  followup: (
    ctx: Context,
    turns: Turn[],
    stances: Wave['stances'],
    kind: 'whatif' | 'callon',
    question: string,
    personaId: string | null,
    waveId: string,
  ) =>
    json<{ turn: Turn; wave: Wave }>('/api/followup', {
      ...ctx,
      turns,
      stances,
      kind,
      question,
      persona_id: personaId,
      wave_id: waveId,
    }),

  /** Speech. Returns a blob URL plus which Bulbul engine produced it. */
  tts: async (text: string, voiceId: string, tone: Tone, language = 'en-IN', gender = '') => {
    const res = await request('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice_id: voiceId, tone, language, gender }),
    });
    const blob = await res.blob();
    return { blob, engine: res.headers.get('X-Sabha-Engine') ?? 'unknown' };
  },

  stt: async (audio: Blob, keyterms: string[], translate = false) => {
    const form = new FormData();
    form.append('file', audio, 'answer.webm');
    form.append('keyterms', JSON.stringify(keyterms));
    if (translate) form.append('translate', 'true');
    const res = await request('/api/stt', { method: 'POST', body: form });
    return (await res.json()) as { transcript: string };
  },

  /** Mayura bridge: detect + translate. Returns the localized text, the
   * detected source language, and whether Bulbul can voice it natively. */
  translate: async (text: string, target: string) => {
    const res = await request('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, target }),
    });
    return (await res.json()) as { translated: string; language: string; speech: 'native' | 'display-only' };
  },
};

export type TurnEvent =
  | { event: 'meta'; data: { turn_id: string; phase: Phase_; speaker_id: string; target_id: string | null } }
  | { event: 'delta'; data: { text: string } }
  | { event: 'done'; data: { turn: Turn; usage: Record<string, unknown> } }
  | { event: 'error'; data: { code?: string; message: string } };

type Phase_ = Turn['phase'];

/** Stream one debate turn as server-sent events. */
export async function streamTurn(
  body: {
    ctx: Context;
    turns: Turn[];
    phase: Turn['phase'];
    speakerId: string | null;
    turnId: string | null;
    stances: Wave['stances'];
  },
  onEvent: (event: TurnEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await request('/api/turn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ ...body.ctx, turns: body.turns, phase: body.phase, speaker_id: body.speakerId, turn_id: body.turnId, stances: body.stances }),
    signal,
  });
  const reader = res.body?.getReader();
  if (!reader) throw new ApiError(0, 'no_stream', 'The server sent no stream.');

  const decoder = new TextDecoder();
  let buffer = '';
  let eventName = 'message';
  let data = '';
  const dispatch = () => {
    if (!data) return;
    onEvent({ event: eventName, data: JSON.parse(data) } as TurnEvent);
    eventName = 'message';
    data = '';
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline).replace(/\r$/, '');
      buffer = buffer.slice(newline + 1);
      if (line === '') {
        dispatch();
      } else if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        data = line.slice(5).trim();
      }
    }
  }
  dispatch();
}
