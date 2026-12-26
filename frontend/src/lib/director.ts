/**
 * The director. Views call the functions here; nothing in this file renders.
 * It keeps generation a couple of turns ahead of what is on screen, scores the
 * whole table after every turn, and treats speech as an optional layer.
 */
import { api, streamTurn } from './api';
import { player } from './audio';
import { clearLang, getLang, langName, setLang } from './lang';
import { readingMs } from './format';
import { startRecording } from './mic';
import { assignAvatars, makeSlot, useSession, type Slot } from './store';
import type { Context, Persona, PersonaDraft, Tone, Turn, Wave } from './types';

const S = useSession.getState;
const set = useSession.setState;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const message = (err: unknown): string =>
  err instanceof Error && err.message ? err.message : 'Something went wrong.';

const toast = (err: unknown): void => set({ error: message(err) });

/** Poll until `pred` holds or the timeout passes. */
async function waitFor(pred: () => boolean, timeoutMs: number): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (!pred()) {
    if (Date.now() >= end) return false;
    await sleep(120);
  }
  return true;
}

function ctx(): Context {
  const s = S();
  return {
    dilemma: s.dilemmaEn || s.dilemma,
    title: s.title,
    options: s.options,
    personas: s.personas,
    answer: s.answer,
  };
}

const personaById = (id: string | null | undefined): Persona | undefined =>
  S().personas.find((p) => p.id === id);

const voiceOf = (personaId: string | null | undefined): string =>
  personaById(personaId)?.voice.id ?? '';

const genderOf = (personaId: string | null | undefined): string =>
  personaById(personaId)?.gender ?? '';

// ---------------------------------------------------------------------------
// the Mayura bridge: council thinks in English, speaks the user's language
// ---------------------------------------------------------------------------
const tCache = new Map<string, string>();

/** `text` in the session's language (cached). English sessions return as-is. */
export async function localize(text: string): Promise<string> {
  const lang = S().lang;
  if (!text.trim() || lang === 'en-IN') return text;
  const cacheKey = `${lang}|${text}`;
  const hit = tCache.get(cacheKey);
  if (hit !== undefined) return hit;
  try {
    const { translated } = await api.translate(text, lang);
    tCache.set(cacheKey, translated);
    return translated;
  } catch {
    return text; // localization is a layer, never a blocker
  }
}

/** Parallel localization for small field batches. */
async function localizeAll(texts: string[]): Promise<string[]> {
  const out = await Promise.all(texts.map((t) => localize(t)));
  return out;
}

const slotTurn = (slot: Slot): Turn => ({
  id: slot.id,
  phase: slot.phase,
  speaker_id: slot.speakerId ?? '',
  target_id: slot.targetId,
  text: slot.text,
  quote: slot.quote,
  tone: slot.tone,
});

/** Ready turns up to and including slot `index`, with the check-in reply placed before round two. */
export function turnsThrough(index: number): Turn[] {
  const s = S();
  const end = Math.min(index, s.slots.length - 1);
  const out: Turn[] = [];
  let acked = false;
  for (let i = 0; i <= end; i++) {
    const slot = s.slots[i];
    if (slot.phase === 'r2' && s.ack && !acked) {
      out.push(s.ack.turn);
      acked = true;
    }
    if (slot.status === 'ready' && slot.speakerId) out.push(slotTurn(slot));
  }
  return out;
}

function allTurns(): Turn[] {
  const s = S();
  return [...turnsThrough(s.slots.length - 1), ...s.followups.map((f) => f.turn)];
}

/** The newest scoring pass: a round-two wave beats the check-in wave, which beats every round-one wave. */
export function latestStances(): Wave['stances'] {
  const s = S();
  for (let i = s.slots.length - 1; i >= 0; i--) {
    const slot = s.slots[i];
    if (!slot.wave) continue;
    if (slot.phase !== 'r2' && s.ack) return s.ack.wave.stances;
    return slot.wave.stances;
  }
  if (s.ack) return s.ack.wave.stances;
  const last = s.followups.at(-1);
  return last?.wave.stances ?? s.baseline?.stances ?? {};
}

function allReadyThrough(index: number): boolean {
  return index < 0 || S()
    .slots.slice(0, index + 1)
    .every((slot) => slot.status === 'ready');
}

const phaseLabel = (phase: Slot['phase']): string =>
  phase === 'opening' ? 'Opening' : phase === 'r1' ? 'Round 1' : 'Round 2';

function waveLabel(slot: Slot): string {
  const s = S();
  const n = s.slots.slice(0, s.slots.indexOf(slot) + 1).filter((x) => x.phase === slot.phase).length;
  return `${phaseLabel(slot.phase)} · ${n}`;
}

// ---------------------------------------------------------------------------
// speech clips
// ---------------------------------------------------------------------------
const clips = new Map<string, string>();
let clipFailures = 0;

function rememberClip(key: string, blob: Blob): void {
  const old = clips.get(key);
  if (old) URL.revokeObjectURL(old);
  clips.set(key, URL.createObjectURL(blob));
}

function forgetClip(key: string): void {
  const url = clips.get(key);
  if (url) URL.revokeObjectURL(url);
  clips.delete(key);
}

function engineFrom(header: string): 'pro' | 'flash' | 'mock' | undefined {
  if (header.includes('v4-pro')) return 'pro';
  if (header.includes('flash')) return 'flash';
  if (header === 'mock') return 'mock';
  return undefined;
}

/** Fetch (or reuse) the clip for `key`. Resolves true when it can be played. */
async function loadAudio(key: string, text: string, voiceId: string, tone: Tone, gender = ''): Promise<boolean> {
  const status = S().audioStatus[key];
  if (status === 'ready') return clips.has(key);
  if (status === 'failed') return false;
  if (status === 'loading') {
    await waitFor(() => S().audioStatus[key] !== 'loading', 90_000);
    return S().audioStatus[key] === 'ready';
  }
  useSession.getState().setAudio(key, 'loading');
  try {
    const { blob, engine } = await api.tts(text, voiceId, tone, S().lang, gender);
    rememberClip(key, blob);
    useSession.getState().setAudio(key, 'ready');
    const tier = engineFrom(engine);
    if (tier) set({ engine: tier });
    return true;
  } catch (err) {
    useSession.getState().setAudio(key, 'failed');
    clipFailures += 1;
    if (clipFailures >= 2) {
      set({ voiceOn: false, engine: 'text' });
      toast(new Error('Speech is unavailable right now, so the council will continue in text.'));
    }
    return false;
  }
}

function playClip(key: string, onEnded?: () => void): boolean {
  const url = clips.get(key);
  if (!url) return false;
  player.play(key, url, onEnded);
  return true;
}

player.onStopped((key) => set({ speakingId: key }));

// ---------------------------------------------------------------------------
// generation and scoring
// ---------------------------------------------------------------------------
const controllers = new Map<string, AbortController>();

async function generateSlot(index: number, withAudio: boolean): Promise<void> {
  const slot = S().slots[index];
  if (!slot || slot.status === 'streaming') return;
  controllers.get(slot.id)?.abort();
  const controller = new AbortController();
  controllers.set(slot.id, controller);
  const token = slot.token + 1;
  const opening = slot.phase === 'opening';
  useSession.getState().patchSlot(index, {
    status: 'streaming',
    text: '',
    quote: null,
    error: null,
    token,
    wave: null,
    ...(opening ? {} : { speakerId: null, targetId: null }),
  });
  try {
    await streamTurn(
      {
        ctx: ctx(),
        turns: opening ? [] : turnsThrough(index - 1),
        phase: slot.phase,
        speakerId: opening ? slot.speakerId : null,
        turnId: slot.id,
        stances: opening ? (S().baseline?.stances ?? {}) : latestStances(),
      },
      (event) => {
        const live = S().slots[index];
        if (!live || live.token !== token) return;
        if (event.event === 'meta') {
          useSession.getState().patchSlot(index, {
            speakerId: event.data.speaker_id,
            targetId: event.data.target_id,
          });
        } else if (event.event === 'delta') {
          // Non-English sessions wait for the finished, translated line
          // instead of showing raw English tokens mid-stream.
          if (S().lang === 'en-IN') {
            useSession.getState().patchSlot(index, { text: (live.text + event.data.text).slice(0, 1600) });
          }
        } else if (event.event === 'done') {
          const turn = event.data.turn;
          useSession.getState().patchSlot(index, {
            text: turn.text,
            speakerId: turn.speaker_id,
            targetId: turn.target_id,
            status: 'ready',
          });
        } else {
          useSession.getState().patchSlot(index, { status: 'failed', error: event.data.message });
        }
      },
      controller.signal,
    );
  } catch (err) {
    const live = S().slots[index];
    if (live && live.token === token) {
      useSession.getState().patchSlot(index, { status: 'failed', error: controller.signal.aborted ? null : message(err) });
    }
  }
  if (S().slots[index]?.status !== 'ready') return;
  if (S().lang !== 'en-IN') {
    const ready = S().slots[index];
    const localized = await localize(ready.text);
    if (S().slots[index]?.id === ready.id) useSession.getState().patchSlot(index, { localized });
  }
  await scoreSlot(index);
  if (withAudio && S().voiceOn) {
    const live = S().slots[index];
    void loadAudio(live.id, live.localized ?? live.text, voiceOf(live.speakerId), live.tone, genderOf(live.speakerId));
  }
}

async function scoreSlot(index: number): Promise<void> {
  const slot = S().slots[index];
  if (!slot || slot.status !== 'ready' || slot.wave) return;
  try {
    const wave = await api.score(ctx(), turnsThrough(index), slot.id, waveLabel(slot), slot.id);
    const live = S().slots[index];
    if (live && live.id === slot.id && live.status === 'ready') {
      useSession.getState().patchSlot(index, { wave, quote: wave.quote ?? null, tone: wave.tone ?? 'neutral' });
    }
  } catch (err) {
    toast(err);
  }
}

async function scoreBaseline(): Promise<void> {
  try {
    const wave = await api.score(ctx(), [], 'w0', 'Before the debate', null);
    set({ baseline: wave });
  } catch (err) {
    toast(err);
  }
}

async function ensureGenerated(index: number): Promise<void> {
  const slot = S().slots[index];
  if (!slot || slot.status === 'ready') return;
  if (slot.status === 'streaming') {
    await waitFor(() => S().slots[index]?.status !== 'streaming', 150_000);
    return;
  }
  await generateSlot(index, true);
}

let prefetchRun = 0;

/**
 * Make sure turns up to two past `index` exist, and that their clips are
 * fetched when speech is on. A reply can only be planned once every earlier
 * turn is on record, so this walks forward one at a time.
 */
async function prefetchFrom(index: number): Promise<void> {
  const run = ++prefetchRun;
  for (let j = Math.max(0, index); j < S().slots.length && j <= index + 2; j++) {
    if (!(await waitFor(() => allReadyThrough(j - 1), 150_000))) return;
    if (run !== prefetchRun) return;
    const slot = S().slots[j];
    if (slot.status === 'pending' || slot.status === 'failed') {
      await generateSlot(j, true);
    } else if (slot.status === 'ready' && S().voiceOn && !S().audioStatus[slot.id]) {
      void loadAudio(slot.id, slot.localized ?? slot.text, voiceOf(slot.speakerId), slot.tone, genderOf(slot.speakerId));
    }
  }
}

// ---------------------------------------------------------------------------
// auto-play
// ---------------------------------------------------------------------------
let autoRun = 0;
let hold: ReturnType<typeof setTimeout> | null = null;

const clearHold = (): void => {
  if (hold) clearTimeout(hold);
  hold = null;
};

function stopTurn(): void {
  clearHold();
  player.stop();
}

async function autoPlaySlot(index: number): Promise<void> {
  const run = ++autoRun;
  if (!(await waitFor(() => ['ready', 'failed'].includes(S().slots[index]?.status), 150_000))) return;
  if (run !== autoRun) return;
  const slot = S().slots[index];
  if (!slot || slot.status !== 'ready') return;
  if (S().voiceOn && S().engine !== 'text') {
    const ready = await loadAudio(slot.id, slot.localized ?? slot.text, voiceOf(slot.speakerId), slot.tone, genderOf(slot.speakerId));
    if (run !== autoRun) return;
    if (ready) {
      player.play(slot.id, clips.get(slot.id) ?? '', () => {
        if (run === autoRun) void revealNext();
      });
      return;
    }
    if (run !== autoRun) return;
  }
  hold = setTimeout(() => {
    hold = null;
    if (run === autoRun) void revealNext();
  }, readingMs(slot.text));
}

// ---------------------------------------------------------------------------
// assembly and introductions
// ---------------------------------------------------------------------------
const ASSEMBLY_STEPS = [
  'Reading your dilemma…',
  'Framing the decision…',
  'Choosing who should be at the table…',
  'Writing how each of them sees it…',
];

export async function assemble(dilemma: string): Promise<void> {
  const text = dilemma.trim();
  if (text.length < 12) {
    toast(new Error('Tell the council a little more, at least a sentence or two.'));
    return;
  }
  const keep = { voiceOn: S().voiceOn, autoPlay: S().autoPlay, engine: S().engine };
  newSession();
  set({ view: 'assembling', dilemma: text, seated: 0, assemblyStatus: ASSEMBLY_STEPS[0], assemblySkip: false, ...keep });
  let step = 0;
  const ticker = setInterval(() => {
    step = Math.min(step + 1, ASSEMBLY_STEPS.length - 1);
    if (S().view === 'assembling') set({ assemblyStatus: ASSEMBLY_STEPS[step] });
  }, 2400);
  try {
    // Mayura detects the language and, when it isn't English, hands the
    // council an English dilemma to argue over.
    const bridged = await api.translate(text, 'en-IN');
    const detected = bridged.language || 'en-IN';
    const dilemmaEn = detected.startsWith('en') ? text : bridged.translated;
    setLang(detected);
    set({
      lang: detected,
      dilemmaEn: detected.startsWith('en') ? '' : dilemmaEn,
      speechNative: bridged.speech === 'native',
      assemblyStatus: detected === 'en-IN' ? ASSEMBLY_STEPS[0] : `${ASSEMBLY_STEPS[0]} (${langName(detected)})`,
    });
    const result = await api.assemble(dilemmaEn);
    clearInterval(ticker);
    if (S().view !== 'assembling') return;
    const personas = result.personas;
    set({
      title: result.title,
      options: result.options,
      personas,
      avatarIds: assignAvatars(personas, {}),
      assemblyStatus: 'Taking their seats…',
    });
    void scoreBaseline();
    for (let i = 1; i <= personas.length; i++) {
      set({ seated: i });
      if (i < personas.length && !S().assemblySkip) await sleep(420);
    }
    set({ view: 'intros', introIndex: 0, introAuto: false });
    if (S().voiceOn) {
      void speakIntro(0);
      void prefetchIntros();
    }
  } catch (err) {
    clearInterval(ticker);
    if (S().view !== 'assembling') return;
    toast(err);
    set({ view: 'intake' });
  }
}

export function skipAssembly(): void {
  set({ assemblySkip: true, seated: S().personas.length });
}

let introHold: ReturnType<typeof setTimeout> | null = null;

const clearIntroHold = (): void => {
  if (introHold) clearTimeout(introHold);
  introHold = null;
};

const introKey = (personaId: string): string => `intro-${personaId}`;

async function speakIntro(index: number): Promise<void> {
  const persona = S().personas[index];
  if (!persona) return;
  const key = introKey(persona.id);
  const localized = await localize(persona.intro);
  if (S().view === 'intros') {
    set({ introLocalized: { ...S().introLocalized, [persona.id]: localized } });
  }
  const ok = await loadAudio(key, localized, persona.voice.id, 'neutral', persona.gender);
  if (ok && S().view === 'intros' && S().introIndex === index && S().voiceOn) {
    playClip(key, () => {
      if (S().view === 'intros' && S().introAuto && S().introIndex === index) nextIntro();
    });
  }
}

/** Load the remaining introductions one after another, so Auto keeps moving. */
async function prefetchIntros(): Promise<void> {
  const ids = S().personas.map((p) => p.id);
  for (let i = S().introIndex + 1; i < ids.length; i++) {
    if (!S().voiceOn || S().view !== 'intros') return;
    const persona = S().personas[i];
    if (!persona) return;
    const localized = await localize(persona.intro);
    if (S().view === 'intros') {
      set({ introLocalized: { ...S().introLocalized, [persona.id]: localized } });
    }
    await loadAudio(introKey(persona.id), localized, persona.voice.id, 'neutral', persona.gender);
  }
}

export function showIntro(index: number): void {
  const s = S();
  if (!s.personas[index]) return;
  clearIntroHold();
  player.stop();
  set({ introIndex: index });
  if (s.voiceOn) {
    void speakIntro(index);
    void prefetchIntros();
  }
  if (s.introAuto) {
    // Without speech the card simply changes; with it, the clip's end moves things along.
    introHold = setTimeout(() => {
      if (S().introAuto && S().introIndex === index) nextIntro();
    }, s.voiceOn ? 11_000 : 3400);
  }
}

export function nextIntro(): void {
  const s = S();
  if (s.introIndex + 1 >= s.personas.length) {
    finishIntros();
    return;
  }
  showIntro(s.introIndex + 1);
}

export function setIntroAuto(on: boolean): void {
  set({ introAuto: on });
  if (!on) {
    clearIntroHold();
    return;
  }
  showIntro(S().introIndex);
}

export function skipIntros(): void {
  finishIntros();
}

function finishIntros(): void {
  clearIntroHold();
  player.stop();
  set({ view: 'council', introAuto: false });
}

// ---------------------------------------------------------------------------
// roster
// ---------------------------------------------------------------------------
/** Who else the model thinks belongs at this table. */
export function suggestDrafts(): Promise<PersonaDraft[]> {
  return api.suggest(ctx()).then(({ suggestions }) => suggestions);
}

export async function addPersona(draft: PersonaDraft): Promise<boolean> {
  if (S().personas.length >= 7) {
    toast(new Error('Seven members is the most one table can hold.'));
    return false;
  }
  set({ busy: true });
  try {
    const persona = await api.finalizePersona(draft, ctx());
    const personas = [...S().personas, persona];
    set({
      personas,
      avatarIds: assignAvatars(personas, S().avatarIds),
      baseline: null,
      busy: false,
    });
    void scoreBaseline();
    return true;
  } catch (err) {
    toast(err);
    set({ busy: false });
    return false;
  }
}

export function updatePersona(id: string, patch: Partial<Persona>): void {
  set({
    personas: S().personas.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    baseline: null,
  });
  void scoreBaseline();
}

export function removePersona(id: string): void {
  if (S().personas.length <= 3) {
    toast(new Error('A council needs at least three members.'));
    return;
  }
  set({ personas: S().personas.filter((p) => p.id !== id), baseline: null });
  void scoreBaseline();
}

// ---------------------------------------------------------------------------
// debate
// ---------------------------------------------------------------------------
export async function startDebate(): Promise<void> {
  const s = S();
  if (s.view !== 'council' || !s.personas.length) return;
  stopTurn();
  autoRun++;
  const n = s.personas.length;
  const slots: Slot[] = [
    ...s.personas.map((p, i) => makeSlot(`t${i + 1}`, 'opening', p.id)),
    ...Array.from({ length: n }, (_, k) => makeSlot(`t${n + k + 1}`, 'r1')),
  ];
  set({
    view: 'debate',
    slots,
    reveal: 0,
    checkin: null,
    checkinState: 'idle',
    answer: null,
    ack: null,
    verdict: null,
    verdictState: 'idle',
    followups: [],
  });
  if (!S().baseline) await scoreBaseline();
  if (S().view !== 'debate') return;
  // Opening positions are blind, so they are written together, one member
  // after another; the first is on screen and streaming right away.
  s.personas.forEach((_, i) => {
    setTimeout(() => {
      if (S().view === 'debate' && S().slots[i]?.id === slots[i].id && S().slots[i].status === 'pending') {
        void generateSlot(i, true);
      }
    }, i * 350);
  });
  void prefetchFrom(0);
  if (S().autoPlay) void autoPlaySlot(0);
}

export async function revealNext(): Promise<void> {
  const s = S();
  if (s.view !== 'debate' || !['idle', 'skipped', 'answered'].includes(s.checkinState)) return;
  stopTurn();
  const slots = s.slots;
  const lastR1 = slots.map((slot) => slot.phase).lastIndexOf('r1');
  const cur = slots[s.reveal];
  if (cur && cur.phase === 'r1' && s.reveal === lastR1) {
    void openCheckin();
    return;
  }
  const next = s.reveal + 1;
  if (next >= slots.length) {
    void goVerdict();
    return;
  }
  set({ reveal: next });
  void ensureGenerated(next);
  void prefetchFrom(next);
  if (s.autoPlay) void autoPlaySlot(next);
}

export function retryTurn(): void {
  const index = S().reveal;
  const slot = S().slots[index];
  if (!slot || slot.status !== 'failed') return;
  void generateSlot(index, true);
}

/** Jump from the replies straight to the check-in; turns never shown are dropped from the record. */
export function skipToCheckin(): void {
  const s = S();
  if (s.view !== 'debate' || s.checkinState !== 'idle') return;
  stopTurn();
  autoRun++;
  prefetchRun++;
  const keep = s.slots.slice(0, s.reveal + 1);
  const kept = new Set(keep.map((slot) => slot.id));
  controllers.forEach((controller, id) => {
    if (!kept.has(id)) controller.abort();
  });
  set({ slots: keep, reveal: keep.length - 1 });
  void openCheckin();
}

export async function openCheckin(): Promise<void> {
  if (S().checkinState !== 'idle') return;
  set({ checkinState: 'loading' });
  try {
    const checkin = await api.checkin(ctx(), turnsThrough(S().slots.length - 1), latestStances());
    set({ checkin, checkinState: 'asking' });
    if (S().lang !== 'en-IN') {
      const [question, ...labels] = await localizeAll([checkin.question, ...checkin.options.map((o) => o.label)]);
      set({
        checkinLocalized: {
          question,
          options: checkin.options.map((o, i) => ({ id: o.id, label: labels[i] ?? o.label })),
        },
      });
    }
    if (S().voiceOn) {
      void loadAudio('checkin', S().checkinLocalized?.question ?? checkin.question, voiceOf(checkin.asked_by), 'neutral', genderOf(checkin.asked_by));
    }
  } catch (err) {
    toast(err);
    set({ checkinState: 'idle' });
  }
}

/** Prefer the localized question once it exists; English otherwise. */
function localizeSyncQuestion(): string {
  return S().checkinLocalized?.question ?? S().checkin?.question ?? '';
}
void localizeSyncQuestion;

export async function submitAnswer(text: string): Promise<void> {
  const s = S();
  if (s.checkinState !== 'asking') return;
  const clean = text.trim();
  if (!clean) {
    toast(new Error('Answer in your own words, pick one of the options, or skip.'));
    return;
  }
  stopTurn();
  set({ checkinState: 'submitting', answer: { question: s.checkin?.question ?? '', text: clean } });
  try {
    const { reply, wave } = await api.answer(ctx(), turnsThrough(s.slots.length - 1), latestStances(), s.checkin?.asked_by ?? null);
    const ackLocalized = await localize(reply.text);
    set({ ack: { turn: reply, wave, localized: ackLocalized }, checkinState: 'answered' });
    if (S().voiceOn) {
      void loadAudio('ack', ackLocalized, voiceOf(reply.speaker_id), wave.tone ?? 'neutral', genderOf(reply.speaker_id)).then((ok) => {
        if (ok && S().checkinState === 'answered' && S().voiceOn) playClip('ack');
      });
    }
  } catch (err) {
    toast(err);
    set({ checkinState: 'asking', answer: null });
  }
}

export function skipAnswer(): void {
  if (S().checkinState !== 'asking') return;
  player.stop();
  set({ checkinState: 'skipped' });
  startRound2();
}

/** Round two is planned only now: every reply answers whoever challenged its speaker. */
export function startRound2(): void {
  const s = S();
  if (s.checkinState !== 'answered' && s.checkinState !== 'skipped') return;
  if (s.slots.some((slot) => slot.phase === 'r2')) return; // already planned — never seat the round twice
  stopTurn();
  const base = s.slots.length;
  const extra = Array.from({ length: s.personas.length }, (_, k) => makeSlot(`t${base + k + 1}`, 'r2'));
  set({ slots: [...s.slots, ...extra], reveal: base });
  void ensureGenerated(base);
  void prefetchFrom(base);
  if (s.autoPlay) void autoPlaySlot(base);
}

export async function goVerdict(): Promise<void> {
  const s = S();
  if (s.verdictState === 'loading') return;
  stopTurn();
  autoRun++;
  set({ view: 'verdict', verdictState: 'loading' });
  // The last turn's score may still be on its way back.
  await waitFor(() => !!S().slots[S().slots.length - 1]?.wave, 12_000);
  try {
    const verdict = await api.verdict(ctx(), allTurns(), latestStances());
    set({ verdict, verdictState: 'ready' });
    if (S().lang !== 'en-IN') {
      const [headline, conclusion, agreements, nextSteps, ...dDetails] = await localizeAll([
        verdict.headline,
        verdict.conclusion,
        verdict.agreements.join('\n'),
        verdict.next_steps.join('\n'),
        ...verdict.disagreements.map((d) => d.detail),
      ]);
      set({
        verdictLocalized: {
          headline,
          conclusion,
          agreements: agreements.split('\n'),
          next_steps: nextSteps.split('\n'),
          disagreements: verdict.disagreements.map((d, i) => ({ ...d, detail: dDetails[i] ?? d.detail })),
        },
      });
    }
  } catch (err) {
    toast(err);
    set({ verdictState: 'failed' });
  }
}

export async function askFollowup(
  kind: 'whatif' | 'callon',
  question: string,
  personaId: string | null,
): Promise<void> {
  if (S().followupBusy) return;
  set({ followupBusy: true });
  try {
    const waveId = `f${S().followups.length + 1}`;
    const { turn, wave } = await api.followup(ctx(), allTurns(), latestStances(), kind, question, personaId, waveId);
    const localized = await localize(turn.text);
    set({ followups: [...S().followups, { kind, question, turn, wave, localized }], followupBusy: false });
    if (S().voiceOn) {
      void loadAudio(turn.id, localized, voiceOf(turn.speaker_id), wave.tone ?? 'neutral', genderOf(turn.speaker_id)).then((ok) => {
        if (ok && S().voiceOn) playClip(turn.id);
      });
    }
  } catch (err) {
    toast(err);
    set({ followupBusy: false });
  }
}

// ---------------------------------------------------------------------------
// voice and pacing controls
// ---------------------------------------------------------------------------
/** Speak the turn on screen. Pass `retry` after a clip failed to fetch. */
export async function speakRevealed(index: number, retry = false): Promise<void> {
  const slot = S().slots[index];
  if (!slot || slot.status !== 'ready') return;
  if (retry) {
    forgetClip(slot.id);
    const rest = Object.fromEntries(Object.entries(S().audioStatus).filter(([key]) => key !== slot.id));
    set({ audioStatus: rest });
  }
  const ok = await loadAudio(slot.id, slot.localized ?? slot.text, voiceOf(slot.speakerId), slot.tone, genderOf(slot.speakerId));
  if (ok && S().reveal === index && S().view === 'debate' && !S().autoPlay) playClip(slot.id);
}

/** Hush the current line. Under Auto-Play the debate moves on after a reading pause. */
export function stopSpeech(): void {
  const run = autoRun;
  player.stop();
  if (!S().autoPlay) return;
  const slot = S().slots[S().reveal];
  if (!slot) return;
  clearHold();
  hold = setTimeout(() => {
    hold = null;
    if (run === autoRun) void revealNext();
  }, readingMs(slot.text));
}

export function setVoice(on: boolean): void {
  if (on) player.unlock();
  set({ voiceOn: on });
  if (!on) {
    player.stop();
    return;
  }
  const s = S();
  if (s.view === 'intros') {
    void speakIntro(s.introIndex);
    void prefetchIntros();
  } else if (s.view === 'debate') {
    void prefetchFrom(Math.max(0, s.reveal));
    if (s.reveal >= 0) void speakRevealed(s.reveal);
  }
}

export function setAutoPlay(on: boolean): void {
  set({ autoPlay: on });
  if (!on) {
    autoRun++;
    clearHold();
    return;
  }
  if (S().view === 'debate' && S().reveal >= 0) void autoPlaySlot(S().reveal);
}

/** Send a finished recording to Saaras and return the transcript. In
 * non-English sessions, Saaras translates the answer to English so it slots
 * straight into the pipeline. */
export function toText(blob: Blob, keyterms: string[]): Promise<string> {
  const translate = getLang() !== 'en-IN';
  return api.stt(blob, keyterms, translate).then(({ transcript }) => transcript.trim());
}

/** Record one answer with Saaras and return the transcript. */
export async function transcribe(keyterms: string[]): Promise<string> {
  const recorder = await startRecording();
  const blob = await recorder.result;
  return toText(blob, keyterms);
}

export function dismissError(): void {
  set({ error: null });
}

export function newSession(): void {
  stopTurn();
  autoRun++;
  prefetchRun++;
  clearIntroHold();
  controllers.forEach((controller) => controller.abort());
  controllers.clear();
  clips.forEach((url) => URL.revokeObjectURL(url));
  clips.clear();
  tCache.clear();
  clipFailures = 0;
  clearLang();
  useSession.getState().reset();
}
