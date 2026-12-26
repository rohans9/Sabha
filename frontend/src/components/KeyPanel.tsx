/** Bring-your-own-key panel: paste a Sarvam key, validated live, stored in this browser only. */
import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { api } from '../lib/api';
import { clearKey, getKey, setKey } from '../lib/key';
import { useSession } from '../lib/store';
import { Button, Spinner } from './ui';

export function KeyPanel() {
  const open = useSession((s) => s.keyPanel);
  const status = useSession((s) => s.keyStatus);
  const [value, setValue] = useState('');
  const [reveal, setReveal] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const setState = useSession((s) => s.set);

  useEffect(() => {
    if (open) {
      setValue(getKey());
      setNote(null);
    }
  }, [open]);

  if (!open) return null;
  const close = () => setState({ keyPanel: false });

  const save = async () => {
    setKey(value);
    if (!getKey()) {
      setState({ keyStatus: 'needed', keyPanel: false });
      return;
    }
    setState({ keyStatus: 'checking' });
    setNote(null);
    try {
      const health = await api.health();
      const ok = health.services?.llm?.ok;
      if (ok) {
        setState({
          keyStatus: 'valid',
          keyPanel: false,
          engine: health.engine?.includes('pro') ? 'pro' : 'flash',
        });
      } else {
        setState({ keyStatus: 'invalid' });
        const first = Object.values(health.services ?? {})[0];
        setNote(first ? `Sarvam said: ${first.note}` : 'Sarvam rejected this key. Check it and try again.');
      }
    } catch (err) {
      setState({ keyStatus: 'invalid' });
      setNote(err instanceof Error ? err.message : 'Could not reach the Sabha server.');
    }
  };

  const remove = () => {
    clearKey();
    setValue('');
    setState({ keyStatus: 'needed', keyPanel: false });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px]" onClick={close} aria-hidden />
      <div className="card-float animate-rise relative w-[min(460px,94vw)] rounded-3xl p-6">
        <button onClick={close} className="absolute right-3 top-3 rounded-full p-1.5 text-subtle hover:bg-sunken hover:text-ink" aria-label="Close">
          <X size={16} />
        </button>
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-vermilion-soft text-vermilion-deep">
            <KeyRound size={16} />
          </span>
          <div>
            <h2 className="font-display text-[17px] font-semibold text-ink">Bring your own council</h2>
            <p className="text-[12px] text-muted">Paste a Sarvam API key from indus.sarvam.ai</p>
          </div>
        </div>

        <div className="relative mt-4">
          <input
            type={reveal ? 'text' : 'password'}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void save();
            }}
            placeholder="sk-… your key"
            spellCheck={false}
            autoComplete="off"
            className="h-10 w-full rounded-xl border border-line bg-raised px-3 pr-10 text-[13.5px] text-ink placeholder:text-subtle outline-none focus:border-vermilion/60"
          />
          <button
            onClick={() => setReveal(!reveal)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-subtle hover:text-ink"
            aria-label={reveal ? 'Hide key' : 'Show key'}
          >
            {reveal ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>

        {status === 'checking' && (
          <p className="mt-2.5 flex items-center gap-2 text-[12.5px] text-muted">
            <Spinner className="text-vermilion" /> Trying a tiny live call…
          </p>
        )}
        {status === 'invalid' && note && <p className="mt-2.5 text-[12.5px] leading-relaxed text-vermilion-deep">{note}</p>}
        {status === 'valid' && note && <p className="mt-2.5 text-[12.5px] text-sage">{note}</p>}

        <div className="mt-4 flex items-center gap-2">
          <Button onClick={() => void save()} disabled={status === 'checking'} className="h-9 px-4 text-[13px]">
            Use this key
          </Button>
          {getKey() && (
            <Button kind="ghost" onClick={remove} className="h-9 text-[12.5px]">
              Remove key
            </Button>
          )}
        </div>

        <p className="mt-3 border-t border-line pt-3 text-[11.5px] leading-relaxed text-subtle">
          The key is stored only in this browser (localStorage) and sent with each request. The server uses it for your
          calls and never stores or logs it. You can watch the spend at indus.sarvam.ai — a full session costs about ₹2.
        </p>
      </div>
    </div>
  );
}
