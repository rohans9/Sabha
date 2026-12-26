/** Floating minimal top chrome: Sarvam-style wordmark, clean segmented stage pill, unified utility dock. */
import { useState } from 'react';
import { KeyRound, Moon, RotateCcw, Sun, Volume2, VolumeX } from 'lucide-react';
import { newSession, setVoice } from '../lib/director';
import { hasKey } from '../lib/key';
import { useSession, type View } from '../lib/store';
import { twMerge } from './tw';
import { Logo } from './Logo';

const STEPS: { label: string; views: View[] }[] = [
  { label: 'Table', views: ['assembling', 'intros', 'council'] },
  { label: 'Debate', views: ['debate'] },
  { label: 'Verdict', views: ['verdict'] },
];

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () =>
    setDark((current) => {
      const next = !current;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('sabha-theme', next ? 'dark' : 'light');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', next ? '#18141f' : '#f6f6f3');
      return next;
    });
  return { dark, toggle };
}

function useDebatePhase(): string | null {
  const view = useSession((s) => s.view);
  const checkinState = useSession((s) => s.checkinState);
  const slot = useSession((s) => s.slots[s.reveal]);
  if (view !== 'debate') return null;
  if (checkinState === 'loading' || checkinState === 'asking' || checkinState === 'submitting') return 'You';
  if (!slot) return null;
  return slot.phase === 'opening' ? 'Open' : slot.phase === 'r1' ? 'R1' : 'R2';
}

export function Header() {
  const view = useSession((s) => s.view);
  const voiceOn = useSession((s) => s.voiceOn);
  const keyStatus = useSession((s) => s.keyStatus);
  const setState = useSession((s) => s.set);
  const { dark, toggle } = useTheme();
  const subPhase = useDebatePhase();
  const step = STEPS.findIndex((s) => s.views.includes(view));

  return (
    <header className="sticky top-0 z-30 w-full bg-bg/72 px-4 py-2.5 backdrop-blur-md sm:px-6">
      <div className="mx-auto flex h-12 max-w-[1320px] items-center justify-between gap-3">
        {/* Left: Crisp Sarvam-style lowercase wordmark */}
        <button
          onClick={() => (view !== 'intake' ? newSession() : undefined)}
          className={twMerge(
            'inline-flex h-10 items-center gap-2 rounded-full px-2 text-left transition-opacity',
            view !== 'intake' && 'cursor-pointer hover:opacity-80',
          )}
          title={view !== 'intake' ? 'Return to start' : 'sabha'}
        >
          <Logo size={24} />
          <span className="font-sans text-[19px] font-semibold tracking-[-0.045em] text-ink">
            sabha
          </span>
        </button>

        {/* Center: Floating segmented stage pill (hidden on Intake for pure calm) */}
        {view !== 'intake' && (
          <nav
            aria-label="Session stage"
            className="glass hidden items-center gap-0.5 rounded-full p-1 shadow-xs md:flex"
          >
            {STEPS.map((s, i) => {
              const active = i === step;
              const done = i < step;
              return (
                <span
                  key={s.label}
                  className={twMerge(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[12px] font-semibold transition-all duration-200',
                    active
                      ? 'bg-vermilion text-white shadow-xs'
                      : done
                        ? 'text-ink'
                        : 'text-subtle',
                  )}
                >
                  {s.label}
                  {active && subPhase && (
                    <span className="font-mono-num rounded-full bg-white/20 px-1.5 py-px text-[9.5px] font-semibold">
                      {subPhase}
                    </span>
                  )}
                </span>
              );
            })}
          </nav>
        )}

        {/* Right: Single unified glass utility dock */}
        <div className="glass inline-flex h-10 items-center rounded-full p-1 shadow-xs">
          <button
            onClick={() => setState({ keyPanel: true })}
            title={hasKey() ? 'Manage your Sarvam API key' : 'Add your Sarvam API key'}
            aria-label="API Key"
            className="relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            <KeyRound size={14} />
            <span
              className={twMerge(
                'h-1.5 w-1.5 rounded-full',
                keyStatus === 'valid'
                  ? 'bg-sage'
                  : keyStatus === 'needed' || keyStatus === 'invalid'
                    ? 'bg-vermilion animate-pulse'
                    : 'bg-line-strong',
              )}
              aria-hidden
            />
          </button>

          <span className="h-4 w-px bg-line" aria-hidden />

          <button
            onClick={() => setVoice(!voiceOn)}
            title={voiceOn ? 'Mute council voice' : 'Enable council voice'}
            aria-label={voiceOn ? 'Mute council voice' : 'Enable council voice'}
            className={twMerge(
              'inline-flex h-8 cursor-pointer items-center justify-center rounded-full px-2.5 transition-colors',
              voiceOn ? 'bg-vermilion-soft text-vermilion' : 'text-muted hover:bg-sunken hover:text-ink',
            )}
          >
            {voiceOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>

          <span className="h-4 w-px bg-line" aria-hidden />

          <button
            onClick={toggle}
            title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          {view !== 'intake' && (
            <>
              <span className="h-4 w-px bg-line" aria-hidden />
              <button
                onClick={() => newSession()}
                title="Start a new council"
                aria-label="Start a new council"
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-muted transition-colors hover:bg-sunken hover:text-ink"
              >
                <RotateCcw size={13} />
                <span className="hidden sm:inline">New</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
