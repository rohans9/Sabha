/** Intake: the sky, the सभा mark, and a frosted composer for the dilemma. */
import { useRef, useState } from 'react';
import { KeyRound, Mic, Square } from 'lucide-react';
import { assemble, toText } from '../lib/director';
import { player } from '../lib/audio';
import { useSession } from '../lib/store';
import { Button, Dots, Spinner, TextArea } from '../components/ui';

interface Rec {
  stop: () => void;
  result: Promise<Blob>;
}

const STARTERS = [
  'I have a chance to move to Japan for work I have wanted all my life, but my parents are aging and alone in Pune. Should I go?',
  'Should I quit a stable ₹36 lakh job to build the startup idea I keep not starting?',
  'My co-founder wants to sell the company now; I think we are two years from triple. Do I push to stay?',
  'Should my parents sell the family home to fund my sibling’s treatment abroad?',
];

export function Intake() {
  const dilemma = useSession((s) => s.dilemma);
  const engine = useSession((s) => s.engine);
  const busy = useSession((s) => s.busy);
  const keyStatus = useSession((s) => s.keyStatus);
  const setState = useSession((s) => s.set);
  const keyNeeded = keyStatus === 'needed';
  const [text, setText] = useState(dilemma);
  const [recording, setRecording] = useState(false);
  const [busyMic, setBusyMic] = useState(false);
  const recorder = useRef<Rec | null>(null);

  const begin = () => {
    player.unlock();
    void assemble(text);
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
    <div className="intake-sky flex min-h-[calc(100dvh-3.5rem)] flex-col items-center px-4 pb-16 pt-10 sm:pt-16">
      <div className="animate-rise flex flex-col items-center text-center">
        <span className="font-deva text-[64px] font-semibold leading-none text-[color:var(--on-sky)] drop-shadow-sm sm:text-[76px]">सभा</span>
        <h1 className="mt-5 max-w-[620px] font-display text-[30px] font-semibold leading-tight text-[color:var(--on-sky)] drop-shadow-sm sm:text-[40px]">
          What are you torn between?
        </h1>
        <p className="mt-2.5 max-w-[480px] text-[14.5px] leading-relaxed text-[color:var(--on-sky)] opacity-85">
          We’ll gather the right room and let them talk it out.
        </p>
      </div>

      <div className="glass animate-rise mt-8 w-[min(640px,94vw)] rounded-3xl p-4 shadow-xl" style={{ animationDelay: '80ms' }}>
        {keyNeeded && (
          <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-vermilion/40 bg-vermilion-soft/60 px-3 py-2.5">
            <KeyRound size={15} className="shrink-0 text-vermilion-deep" />
            <p className="flex-1 text-[12.5px] leading-snug text-ink">
              This demo runs on <span className="font-semibold">your</span> Sarvam key — add it once, it stays in this browser and is never stored on the server.
            </p>
            <button onClick={() => setState({ keyPanel: true })} className="shrink-0 rounded-full bg-vermilion px-3 py-1.5 text-[12px] font-medium text-white hover:bg-vermilion-deep">
              Add key
            </button>
          </div>
        )}
        <TextArea
          rows={4}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Lay your dilemma on the table — a sentence or two is enough…"
          className="border-transparent bg-transparent text-[15px] focus:ring-0"
          maxLength={4000}
        />
        <div className="mt-2 flex items-center gap-2 border-t border-line pt-3">
          <button
            onClick={() => (recording ? stopMic() : void startMic())}
            title={recording ? 'Stop and transcribe (Saaras)' : 'Speak your dilemma (Saaras)'}
            className={recording
              ? 'inline-flex h-9 items-center gap-2 rounded-full bg-vermilion px-3.5 text-[12.5px] font-medium text-white'
              : 'inline-flex h-9 items-center gap-2 rounded-full border border-line px-3.5 text-[12.5px] font-medium text-muted hover:text-ink'}
          >
            {recording ? <Square size={13} /> : <Mic size={14} />}
            {recording ? 'Stop' : busyMic ? <Spinner /> : 'Voice'}
          </button>
          {recording && <span className="flex items-center gap-1" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i} className="voice-bar text-vermilion" />)}</span>}
          {busyMic && <Dots className="text-subtle" />}
          <span className="ml-auto text-[11px] text-subtle tnum">{text.trim().length}/4000</span>
          <Button onClick={begin} disabled={text.trim().length < 12 || busy} className="h-10">
            Convene the council
          </Button>
        </div>
      </div>

      <div className="animate-rise mt-4 flex max-w-[640px] flex-wrap justify-center gap-2" style={{ animationDelay: '160ms' }}>
        {STARTERS.map((starter) => (
          <button
            key={starter}
            onClick={() => setText(starter)}
            className="rounded-full border border-line bg-raised/80 px-3 py-1.5 text-left text-[12px] leading-snug text-muted transition-colors hover:border-vermilion/50 hover:text-ink"
          >
            {starter.length > 74 ? `${starter.slice(0, 72)}…` : starter}
          </button>
        ))}
      </div>

      <p className="mt-8 text-center text-[11.5px] text-subtle" data-engine-line>
        {keyNeeded
          ? 'Bring your own Sarvam key — the council runs on it, in your browser only.'
          : engine === 'mock'
            ? 'Demo mode — the full flow with a scripted council, no credits spent.'
            : engine === 'pro' || engine === 'flash'
              ? 'Live on Sarvam: 105B reasons · Prism scores · Bulbul v4 speaks · Saaras listens.'
              : 'Starting the council engine…'}
      </p>
    </div>
  );
}
