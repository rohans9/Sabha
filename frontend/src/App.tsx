/** Sabha — they argue, they concede, you decide. */
import { useEffect } from 'react';
import { Header } from './components/Header';
import { InteractiveField } from './components/InteractiveField';
import { LivingCourtyard } from './components/LivingCourtyard';
import { KeyPanel } from './components/KeyPanel';
import { ErrorToast, TraceDrawer } from './components/TraceDrawer';
import { api } from './lib/api';
import { useSession, type Engine } from './lib/store';
import { Intake } from './views/Intake';
import { Assembly } from './views/Assembly';
import { Intros } from './views/Intros';
import { Council } from './views/Council';
import { Debate } from './views/Debate';
import { Verdict } from './views/Verdict';

const VIEWS = {
  intake: Intake,
  assembling: Assembly,
  intros: Intros,
  council: Council,
  debate: Debate,
  verdict: Verdict,
} as const;

export default function App() {
  const view = useSession((s) => s.view);
  const Current = VIEWS[view];

  useEffect(() => {
    let cancelled = false;
    api
      .health()
      .then((health) => {
        if (cancelled) return;
        const setState = useSession.getState().set;
        let engine: Engine = 'unknown';
        if (health.mock) {
          engine = 'mock';
          setState({ engine, keyStatus: 'unknown' });
          return;
        }
        if (health.needs_key) {
          setState({ keyStatus: 'needed' });
          return;
        }
        if (health.services?.tts_preferred?.ok) engine = 'pro';
        else if (health.services?.tts_flash?.ok) engine = 'flash';
        else engine = 'text';
        setState({
          engine,
          keyStatus: health.client_key ? (health.services?.llm?.ok ? 'valid' : 'invalid') : 'valid',
        });
        if (health.client_key && health.services?.llm?.ok === false) {
          setState({ error: 'Sarvam rejected your API key. Open the key panel (top right) and check it.' });
        }
        if (!health.client_key && health.has_key === false) {
          setState({ error: 'The server has no Sarvam API key. Add yours with the key button (top right).' });
        }
      })
      .catch(() => {
        if (!cancelled) {
          useSession.getState().set({ error: 'Could not reach the Sabha server. Start it with: uvicorn app.main:app --port 8000' });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative flex min-h-dvh flex-col bg-bg">
      {view === 'intake' ? <LivingCourtyard /> : <InteractiveField />}
      <div className="relative z-10 flex min-h-dvh flex-col">
        <Header />
        <main className="flex-1">
          <Current />
        </main>
        <TraceDrawer />
        <KeyPanel />
        <ErrorToast />
      </div>
    </div>
  );
}
