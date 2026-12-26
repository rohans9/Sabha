/** Intake: rotating multilingual sabha wordmark (Sarvam-style sans in English), one calm composer, quiet chips. */
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, KeyRound, Mic, Square } from 'lucide-react';
import { assemble, toText } from '../lib/director';
import { player } from '../lib/audio';
import { useSession } from '../lib/store';
import { Dots, Spinner, TextArea } from '../components/ui';

interface Rec {
  stop: () => void;
  result: Promise<Blob>;
}

const TITLES: { text: string; lang: string; font: string }[] = [
  { text: 'sabha', lang: 'EN', font: '"Plus Jakarta Sans", sans-serif' },
  { text: 'सभा', lang: 'HI', font: '"Noto Sans Devanagari", sans-serif' },
  { text: 'சபை', lang: 'TA', font: '"Noto Sans Tamil", sans-serif' },
  { text: 'సభ', lang: 'TE', font: '"Noto Sans Telugu", sans-serif' },
  { text: 'ಸಭೆ', lang: 'KN', font: '"Noto Sans Kannada", sans-serif' },
  { text: 'সভা', lang: 'BN', font: '"Noto Sans Bengali", sans-serif' },
  { text: 'સભા', lang: 'GU', font: '"Noto Sans Gujarati", sans-serif' },
  { text: 'സഭ', lang: 'ML', font: '"Noto Sans Malayalam", sans-serif' },
];

const STARTERS = [
  {
    label: 'Move abroad',
    prompt: 'I have a chance to move to Japan for work I have wanted all my life, but my parents are aging and alone in Pune. Should I go?',
  },
  {
    label: 'Quit for a startup',
    prompt: 'Should I quit a stable ₹36 lakh job to build the startup idea I keep not starting?',
  },
  {
    label: 'Sell or hold',
    prompt: 'My co-founder wants to sell the company now; I think we are two years from triple. Do I push to stay?',
  },
  {
    label: 'Family home',
    prompt: 'Should my parents sell the family home to fund my sibling’s treatment abroad?',
  },
];

export function Intake() {
  const dilemma = useSession((s) => s.dilemma);
  const busy = useSession((s) => s.busy);
  const keyStatus = useSession((s) => s.keyStatus);
  const setState = useSession((s) => s.set);
  const keyNeeded = keyStatus === 'needed';
  const [text, setText] = useState(dilemma);
  const [recording, setRecording] = useState(false);
  const [busyMic, setBusyMic] = useState(false);
  const [titleIdx, setTitleIdx] = useState(0);
  const recorder = useRef<Rec | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTitleIdx((i) => (i + 1) % TITLES.length);
    }, 2000);
    return () => window.clearInterval(id);
  }, []);

  const currentTitle = TITLES[titleIdx];
  const ready = text.trim().length >= 12 && !busy;

  const begin = () => {
    if (!ready) return;
    player.unlock();
    void assemble(text);
  };

  const pickStarter = (prompt: string) => {
    setText(prompt);
    inputRef.current?.focus();
  };

  const startMic = async () => {
    try {
      const { startRecording } = await import('../lib/mic');
      recorder.current = await startRecording();
      setRecording(true);
    } catch {
      useSession.getState().set({ error: 'Microphone unavailable — type your dilemma instead.' });
    }
  };

  const stopMic = () => {
    const rec = recorder.current;
    if (!rec) return;
    recorder.current = null;
    setRecording(false);
    setBusyMic(true);
    rec.stop();
    void rec.result
      .then((blob) => toText(blob, []))
      .then((out) => {
        if (out) setText((current) => (current ? `${current} ${out}` : out));
      })
      .catch(() => useSession.getState().set({ error: 'Could not transcribe that — type it instead.' }))
      .finally(() => setBusyMic(false));
  };

  return (
    <div className="stage-bg flex min-h-[calc(100dvh-3.75rem)] flex-col items-center justify-center px-5 pb-16 pt-6">
      <div className="animate-rise flex w-full max-w-[680px] flex-col items-center text-center">
        {/* Multilingual cycling wordmark (Sarvam-style crisp lowercase geometric sans in English) */}
        <div className="flex h-[96px] items-center justify-center sm:h-[116px]">
          <div
            key={currentTitle.lang}
            className="animate-script-in relative inline-flex items-baseline gap-3"
          >
            <span
              className={
                currentTitle.lang === 'EN'
                  ? 'text-[68px] font-semibold leading-none tracking-[-0.045em] text-ink sm:text-[84px]'
                  : 'text-[64px] font-semibold leading-none text-ink sm:text-[78px]'
              }
              style={{ fontFamily: currentTitle.font }}
            >
              {currentTitle.text}
            </span>
            <span className="font-mono-num rounded-full border border-line bg-raised/70 px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-subtle">
              {currentTitle.lang}
            </span>
          </div>
        </div>

        <h1 className="mt-2 font-display text-[34px] leading-[1.08] tracking-[-0.015em] text-ink sm:text-[42px]">
          What are you <span className="italic text-vermilion">torn between?</span>
        </h1>

        <p className="mt-2 text-[14.5px] text-muted">
          They argue, they concede, you decide.
        </p>

        {/* Single calm composer */}
        <div className="card-float mt-7 w-full rounded-[24px] p-4 text-left sm:p-5">
          {keyNeeded && (
            <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-vermilion/35 bg-vermilion-soft/70 px-3 py-2">
              <KeyRound size={14} className="shrink-0 text-vermilion-deep" />
              <p className="flex-1 text-[12.5px] text-ink">
                Add your Sarvam key to start.
              </p>
              <button
                onClick={() => setState({ keyPanel: true })}
                className="shrink-0 cursor-pointer rounded-full bg-vermilion px-3 py-1 text-[12px] font-semibold text-white hover:bg-vermilion-deep"
              >
                Add key
              </button>
            </div>
          )}

          <TextArea
            ref={inputRef}
            rows={4}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && ready) {
                event.preventDefault();
                begin();
              }
            }}
            placeholder="Describe your dilemma in a sentence or two…"
            className="border-transparent bg-transparent px-1 py-1 text-[16px] leading-relaxed focus:border-transparent focus:ring-0"
            maxLength={4000}
          />

          <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
            <button
              onClick={() => (recording ? stopMic() : void startMic())}
              aria-label={recording ? 'Stop recording' : 'Speak your dilemma'}
              title={recording ? 'Stop and transcribe' : 'Speak in any language'}
              className={
                recording
                  ? 'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-vermilion px-3.5 text-[12.5px] font-medium text-white'
                  : 'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3 text-[12.5px] font-medium text-muted transition-colors hover:bg-sunken hover:text-ink'
              }
            >
              {recording ? <Square size={12} /> : <Mic size={15} />}
              {recording ? 'Stop' : busyMic ? <Spinner /> : 'Voice'}
            </button>

            {recording && (
              <span className="flex items-center gap-1" aria-hidden>
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="voice-bar text-vermilion" />
                ))}
              </span>
            )}
            {busyMic && <Dots className="text-subtle" />}

            <button
              onClick={begin}
              disabled={!ready}
              className="ml-auto inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-vermilion px-6 text-[13.5px] font-semibold text-white shadow-[var(--shadow-btn)] transition-all hover:bg-vermilion-deep disabled:pointer-events-none disabled:opacity-35"
            >
              Convene
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {/* Quiet starter chips */}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {STARTERS.map((s) => {
            const active = text.trim() === s.prompt.trim();
            return (
              <button
                key={s.label}
                onClick={() => pickStarter(s.prompt)}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium backdrop-blur-sm transition-all ${
                  active
                    ? 'border-vermilion/60 bg-vermilion-soft text-vermilion-deep'
                    : 'border-line bg-raised/65 text-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
