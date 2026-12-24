/** Sabha — an AI council that shows its mind changing. */
import { useEffect } from 'react';
import { Header } from './components/Header';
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
        let engine: Engine = 'unknown';
        if (health.mock) engine = 'mock';
        else if (health.services?.tts_preferred?.ok) engine = 'pro';
        else if (health.services?.tts_flash?.ok) engine = 'flash';
        else engine = 'text';
        useSession.getState().set({ engine });
        if (!health.mock && health.has_key === false) {
          useSession.getState().set({ error: 'The server has no Sarvam API key. Add SARVAM_API_KEY to backend/.env, or run with SABHA_MOCK=1 for the demo.' });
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
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="flex-1">
        <Current />
      </main>
      <TraceDrawer />
      <ErrorToast />
    </div>
  );
}
