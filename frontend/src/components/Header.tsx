/** Top bar: mark, wordmark, stage stepper, voice and theme toggles, new session. */
import { useState } from 'react';
import { Moon, KeyRound, RotateCcw, Sun, Volume2, VolumeX } from 'lucide-react';
import { newSession, setVoice } from '../lib/director';
import { hasKey } from '../lib/key';
import { useSession, type View } from '../lib/store';
import { twMerge } from './tw';
import { Logo } from './Logo';
import { Toggle } from './ui';

const STEPS: { label: string; views: View[] }[] = [
  { label: 'Intake', views: ['intake'] },
  { label: 'Table', views: ['assembling', 'intros', 'council'] },
  { label: 'Debate', views: ['debate'] },
  { label: 'Verdict', views: ['verdict'] },
];

const ENGINE_LABEL: Record<string, string> = {
  pro: 'Bulbul v4 Pro',
  flash: 'Bulbul Flash',
  mock: 'Demo voice',
  text: 'Text only',
  unknown: 'Voice',
};

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () =>
    setDark((current) => {
      const next = !current;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('sabha-theme', next ? 'dark' : 'light');
      return next;
    });
  return { dark, toggle };
}

export function Header() {
  const view = useSession((s) => s.view);
  const voiceOn = useSession((s) => s.voiceOn);
  const engine = useSession((s) => s.engine);
  const keyStatus = useSession((s) => s.keyStatus);
  const setState = useSession((s) => s.set);
  const { dark, toggle } = useTheme();
  const step = STEPS.findIndex((s) => s.views.includes(view));

  return (
    <header className="sticky top-0 z-30 glass border-b border-line">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <Logo size={28} />
          <div className="leading-none">
            <div className="font-deva text-[17px] font-semibold text-ink">सभा</div>
            <div className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-subtle">the council</div>
          </div>
        </div>

        <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Stage">
          {STEPS.map((s, i) => (
            <div key={s.label} className="flex items-center gap-1">
              {i > 0 && <span className="mx-1 h-px w-4 bg-line-strong" />}
              <span
                className={twMerge(
                  'rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors',
                  i === step ? 'bg-vermilion-soft text-vermilion-deep' : i < step ? 'text-muted' : 'text-subtle',
                )}
              >
                {s.label}
              </span>
            </div>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setState({ keyPanel: true })}
            title={hasKey() ? 'Your Sarvam key — manage it' : 'Add your Sarvam key to bring the council alive'}
            className="relative inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
          >
            <KeyRound size={13} />
            <span className="hidden sm:inline">Key</span>
            <span
              className={twMerge(
                'absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-raised',
                keyStatus === 'valid' ? 'bg-sage' : keyStatus === 'needed' || keyStatus === 'invalid' ? 'bg-vermilion' : 'bg-line-strong',
              )}
              aria-hidden
            />
          </button>
          <Toggle
            on={voiceOn}
            onClick={() => setVoice(!voiceOn)}
            title={voiceOn ? 'Turn the council’s voice off' : 'Read the council aloud'}
          >
            {voiceOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span className="hidden sm:inline">{ENGINE_LABEL[engine] ?? 'Voice'}</span>
          </Toggle>
          <button
            onClick={toggle}
            title={dark ? 'Switch to daylight' : 'Switch to candlelight'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition-colors hover:text-ink"
          >
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          {view !== 'intake' && (
            <button
              onClick={() => newSession()}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
            >
              <RotateCcw size={13} />
              <span className="hidden sm:inline">New</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
