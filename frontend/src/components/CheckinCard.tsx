/** The check-in: the council asks you the one fact it is missing; answer by option, voice, or text. */
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Mic, Square } from 'lucide-react';
import { AvatarArt } from './avatars';
import { submitAnswer, skipAnswer, toText } from '../lib/director';
import { personaTint } from '../lib/format';
import { useSession } from '../lib/store';
import { Button, Dots, Kbd, Spinner, TextArea } from './ui';

const KEYS = ['A', 'B', 'C', 'D'];

export function CheckinCard() {
  const s = useSession();
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const recorder = useRef<{ stop: () => void; level: () => number; result: Promise<Blob> } | null>(null);
  const [level, setLevel] = useState(0);

  const asking = s.checkinState === 'asking';
  const options = s.checkin?.options ?? [];

  useEffect(() => {
    if (!asking || !options.length) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const idx = ['1', '2', '3', '4'].indexOf(event.key);
      if (idx >= 0 && options[idx]) {
        event.preventDefault();
        submitAnswer(options[idx].label);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [asking, options]);

  if (s.checkinState === 'idle' || s.checkinState === 'skipped') return null;
  const askerIndex = s.personas.findIndex((p) => p.id === s.checkin?.asked_by);
  const asker = s.personas[askerIndex];
  const question = s.checkinLocalized?.question ?? s.checkin?.question ?? '';
  const optionLabel = (id: string, fallback: string) =>
    s.checkinLocalized?.options.find((o) => o.id === id)?.label ?? fallback;

  const startMic = async () => {
    try {
      const { startRecording } = await import('../lib/mic');
      const rec = await startRecording();
      recorder.current = rec;
      setRecording(true);
      const tick = setInterval(() => {
        if (!recorder.current) {
          clearInterval(tick);
          return;
        }
        setLevel(recorder.current.level());
      }, 120);
    } catch {
      useSession.getState().set({ error: 'Microphone unavailable — type your answer instead.' });
    }
  };

  const stopMic = () => {
    const rec = recorder.current;
    if (!rec) return;
    recorder.current = null;
    setRecording(false);
    setBusy(true);
    rec.stop();
    const keyterms = s.personas.map((p) => p.name).concat(s.options.map((o) => o.short));
    void rec.result
      .then((blob) => toText(blob, keyterms))
      .then((out) => {
        if (out) setText((current) => (current ? `${current} ${out}` : out));
      })
      .catch(() => useSession.getState().set({ error: 'Could not transcribe that — type it instead.' }))
      .finally(() => setBusy(false));
  };

  return (
    <div className="card animate-rise w-full rounded-2xl border-vermilion/35 p-5">
      {s.checkinState === 'loading' && (
        <div className="flex items-center justify-center gap-2.5 py-4 text-[13.5px] text-muted">
          <Spinner className="text-vermilion" /> The council is deciding what one fact they are missing…
        </div>
      )}

      {s.checkinState === 'submitting' && (
        <div className="flex items-center justify-center gap-2.5 py-4 text-[13.5px] text-muted">
          <Spinner className="text-vermilion" /> Passing your answer around the table and re-scoring…
        </div>
      )}

      {s.checkinState === 'asking' && asker && (
        <>
          <header className="flex items-center gap-2.5">
            <AvatarArt
              avatarId={s.avatarIds[asker.id] ?? 'a01'}
              background={personaTint(Math.max(0, askerIndex))}
              className="h-9 w-9 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
                <span className="font-semibold text-ink">{asker.name}</span>
                <span className="text-subtle">asks you, for the table</span>
              </div>
              <p className="truncate text-[11px] text-subtle">{asker.role}</p>
            </div>
            <span className="shrink-0 rounded-full bg-vermilion-soft px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-vermilion-deep">
              Your turn
            </span>
          </header>

          <p className="mt-3 font-display text-[19px] font-semibold leading-snug text-ink sm:text-[21px]">
            {question}
          </p>

          <div className="mt-4 grid gap-2">
            {options.map((option, i) => (
              <button
                key={option.id}
                onClick={() => submitAnswer(option.label)}
                className="group flex w-full cursor-pointer items-start gap-3 rounded-xl border border-line bg-sunken/35 px-3.5 py-3 text-left transition-all duration-150 hover:-translate-y-px hover:border-vermilion/60 hover:bg-vermilion-soft/45"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line-strong bg-raised text-[11px] font-bold text-muted transition-colors group-hover:border-vermilion group-hover:bg-vermilion group-hover:text-white">
                  {KEYS[i] ?? i + 1}
                </span>
                <span className="flex-1 text-[13.5px] leading-snug text-ink">
                  {optionLabel(option.id, option.label)}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 border-t border-line pt-3.5">
            <TextArea
              rows={2}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && text.trim()) {
                  event.preventDefault();
                  submitAnswer(text);
                }
              }}
              placeholder="…or tell the table in your own words"
              className="text-[13.5px]"
            />
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                onClick={recording ? stopMic : startMic}
                title={recording ? 'Stop and transcribe' : 'Answer by voice (Saaras)'}
                className={
                  recording
                    ? 'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-vermilion px-3.5 text-[12.5px] font-medium text-white shadow-[var(--shadow-btn)]'
                    : 'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line bg-raised/70 px-3.5 text-[12.5px] font-medium text-muted hover:text-ink'
                }
              >
                {recording ? <Square size={12} /> : <Mic size={14} />}
                {recording ? (
                  <span className="flex items-center gap-1" aria-hidden>
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className="voice-bar"
                        style={{ transform: `scaleY(${0.35 + level * (0.6 + i * 0.1)})` }}
                      />
                    ))}
                  </span>
                ) : (
                  'Voice'
                )}
              </button>
              {busy && <Dots className="text-subtle" />}
              {!recording && options.length > 0 && (
                <span className="hidden items-center gap-1 text-[11px] text-subtle sm:inline-flex">
                  Keys <Kbd>1</Kbd>–<Kbd>{options.length}</Kbd>
                </span>
              )}
              <div className="ml-auto flex items-center gap-2">
                <Button kind="ghost" onClick={() => skipAnswer()} className="h-9 text-[12.5px]">
                  Skip
                </Button>
                <Button onClick={() => submitAnswer(text)} disabled={!text.trim()} className="h-9 px-5 text-[13px]">
                  Send answer
                </Button>
              </div>
            </div>
            {recording && <p className="mt-1.5 text-[11px] text-subtle">Listening — press Stop when finished (up to 28 s).</p>}
          </div>
        </>
      )}

      {s.checkinState === 'answered' && (
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage-soft text-sage">
            <CheckCircle2 size={17} />
          </span>
          <div>
            <p className="font-display text-[17px] font-semibold leading-snug text-ink">
              Your answer is on the table.
            </p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
              Every member just re-scored against what you shared — check the rings and shift pills above before starting round two.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
