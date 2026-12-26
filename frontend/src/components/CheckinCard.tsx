/** The check-in: the council asks you the one fact it is missing; you answer by voice, text, or option. */
import { useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { AvatarArt } from './avatars';
import { submitAnswer, skipAnswer, toText } from '../lib/director';
import { personaTint } from '../lib/format';
import { useSession } from '../lib/store';
import { Button, Dots, Spinner, TextArea } from './ui';

export function CheckinCard() {
  const s = useSession();
  const [text, setText] = useState('');
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const recorder = useRef<{ stop: () => void; level: () => number; result: Promise<Blob> } | null>(null);
  const [level, setLevel] = useState(0);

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
    <div className="card animate-rise rounded-2xl p-4">
      {s.checkinState === 'loading' && (
        <div className="flex items-center gap-2.5 py-2 text-[13px] text-muted">
          <Spinner className="text-vermilion" /> The council is deciding what to ask you…
        </div>
      )}

      {s.checkinState === 'submitting' && (
        <div className="flex items-center gap-2.5 py-2 text-[13px] text-muted">
          <Spinner className="text-vermilion" /> The table is taking your answer in…
        </div>
      )}

      {s.checkinState === 'asking' && asker && (
        <>
          <header className="flex items-center gap-2">
            <AvatarArt avatarId={s.avatarIds[asker.id] ?? 'a01'} background={personaTint(Math.max(0, askerIndex))} className="h-7 w-7 shrink-0" />
            <div className="min-w-0 text-[12px]">
              <span className="font-semibold text-ink">{asker.name}</span>
              <span className="text-subtle"> asks you, for the table —</span>
            </div>
          </header>
          <p className="mt-2 font-display text-[15px] font-medium leading-snug text-ink">{question}</p>

          <div className="mt-3 space-y-1.5">
            {s.checkin?.options.map((option) => (
              <button
                key={option.id}
                onClick={() => submitAnswer(option.label)}
                className="block w-full rounded-xl border border-line bg-raised px-3 py-2 text-left text-[12.5px] leading-snug text-ink transition-colors hover:border-vermilion/60 hover:bg-vermilion-soft/40"
              >
                {optionLabel(option.id, option.label)}
              </button>
            ))}
          </div>

          <div className="mt-3 border-t border-line pt-3">
            <TextArea
              rows={2}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="…or answer in your own words"
              className="text-[13px]"
            />
            <div className="mt-2 flex items-center gap-2">
              <button
                onClick={recording ? stopMic : startMic}
                title={recording ? 'Stop and transcribe' : 'Answer by voice (Saaras)'}
                className={recording
                  ? 'inline-flex h-9 items-center gap-2 rounded-full bg-vermilion px-3.5 text-[12.5px] font-medium text-white'
                  : 'inline-flex h-9 items-center gap-2 rounded-full border border-line px-3.5 text-[12.5px] font-medium text-muted hover:text-ink'}
              >
                {recording ? <Square size={13} /> : <Mic size={14} />}
                {recording ? (
                  <span className="flex items-center gap-1" aria-hidden>
                    {[0, 1, 2, 3].map((i) => (
                      <span key={i} className="voice-bar" style={{ transform: `scaleY(${0.35 + level * (0.6 + i * 0.1)})` }} />
                    ))}
                  </span>
                ) : (
                  'Voice'
                )}
              </button>
              {busy && <Dots className="text-subtle" />}
              <div className="ml-auto flex items-center gap-2">
                <Button kind="ghost" onClick={() => skipAnswer()} className="h-9 text-[12.5px]">
                  Skip
                </Button>
                <Button onClick={() => submitAnswer(text)} disabled={!text.trim()} className="h-9 px-4 text-[12.5px]">
                  Answer
                </Button>
              </div>
            </div>
            {recording && <p className="mt-1.5 text-[11px] text-subtle">Recording — press again to stop (up to 28 s).</p>}
          </div>
        </>
      )}

      {s.checkinState === 'answered' && (
        <p className="text-[12.5px] leading-relaxed text-muted">
          <span className="font-medium text-ink">Your answer is on the table.</span> Every member just re-scored against it — watch the rings.
        </p>
      )}
    </div>
  );
}
