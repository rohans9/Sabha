/** The verdict: the council's unscripted conclusion, the trajectory, what settled and what did not. */
import { useState } from 'react';
import { Check, CircleCheck, MessageSquarePlus, RotateCcw, Sparkles, UserPlus, X } from 'lucide-react';
import { TrajectoryChart } from '../components/TrajectoryChart';
import { AvatarArt } from '../components/avatars';
import { Button, Spinner } from '../components/ui';
import { askFollowup, goVerdict, newSession } from '../lib/director';
import { optionColor, personaTint, shiftsBetween, signed } from '../lib/format';
import { langName } from '../lib/lang';
import { wavesUpTo } from '../lib/selectors';
import { useSession } from '../lib/store';

function FollowupShiftPills({ waveId }: { waveId: string }) {
  const s = useSession();
  const waves = [...wavesUpTo(s, s.slots.length - 1), ...s.followups.map((f) => f.wave)];
  const index = waves.findIndex((w) => w.id === waveId);
  if (index <= 0) return null;
  const shifts = shiftsBetween(waves[index - 1], waves[index], s.options);
  if (!shifts.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {shifts.map((shift) => {
        const pi = s.personas.findIndex((p) => p.id === shift.personaId);
        return (
          <button
            key={`${shift.personaId}:${shift.option.id}`}
            onClick={() => useSession.getState().set({ traceFor: shift.personaId })}
            className="tnum rounded-full border border-line px-1.5 py-px text-[10.5px] font-medium hover:border-vermilion/50"
            title="See the trace"
          >
            <span className="font-semibold text-ink">{s.personas[pi]?.name}</span>{' '}
            <span style={{ color: optionColor(s.options.findIndex((o) => o.id === shift.option.id), s.options.length) }}>{signed(shift.delta)}</span>
          </button>
        );
      })}
    </div>
  );
}

function Followups() {
  const s = useSession();
  const [whatIf, setWhatIf] = useState('');
  const [called, setCalled] = useState<string>('');

  return (
    <section className="card rounded-2xl p-4">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-subtle">Follow-ups</h2>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
        <div className="flex gap-2">
          <input
            value={whatIf}
            onChange={(event) => setWhatIf(event.target.value)}
            placeholder='Ask a "what if" — "what if the savings doubled?"'
            className="h-10 w-full rounded-xl border border-line bg-raised px-3 text-[13px] text-ink placeholder:text-subtle outline-none focus:border-vermilion/60"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && whatIf.trim().length >= 4) {
                void askFollowup('whatif', whatIf, null);
                setWhatIf('');
              }
            }}
          />
          <Button
            kind="line"
            disabled={s.followupBusy || whatIf.trim().length < 4}
            onClick={() => {
              void askFollowup('whatif', whatIf, null);
              setWhatIf('');
            }}
          >
            <Sparkles size={14} /> What if
          </Button>
        </div>
        <div className="flex gap-2">
          <select
            value={called}
            onChange={(event) => setCalled(event.target.value)}
            className="h-10 rounded-xl border border-line bg-raised px-2.5 text-[13px] text-ink outline-none focus:border-vermilion/60"
          >
            <option value="">Call on…</option>
            {s.personas.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <Button
            kind="line"
            disabled={s.followupBusy || !called}
            onClick={() => {
              void askFollowup('callon', '', called);
              setCalled('');
            }}
          >
            <UserPlus size={14} /> Call on
          </Button>
        </div>
      </div>

      {s.followupBusy && (
        <p className="mt-2.5 flex items-center gap-2 text-[12.5px] text-muted">
          <Spinner className="text-vermilion" /> The table is considering it…
        </p>
      )}

      <div className="mt-3 space-y-2.5">
        {s.followups.map((followup) => {
          const index = s.personas.findIndex((p) => p.id === followup.turn.speaker_id);
          return (
            <article key={followup.turn.id} className="animate-rise rounded-xl border border-line bg-raised p-3">
              <header className="flex items-center gap-2">
                <AvatarArt avatarId={s.avatarIds[followup.turn.speaker_id] ?? 'a01'} background={personaTint(Math.max(0, index))} className="h-6 w-6 shrink-0" />
                <span className="text-[13px] font-semibold text-ink">{s.personas[index]?.name}</span>
                <span className="rounded-full bg-sunken px-1.5 py-px text-[10px] font-medium uppercase tracking-[0.08em] text-muted">
                  {followup.kind === 'whatif' ? 'what if' : 'called on'}
                </span>
                {followup.question && <span className="truncate text-[11.5px] italic text-subtle">“{followup.question}”</span>}
              </header>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink">{followup.localized ?? followup.turn.text}</p>
              <FollowupShiftPills waveId={followup.wave.id} />
            </article>
          );
        })}
        {!s.followups.length && !s.followupBusy && (
          <p className="flex items-center gap-1.5 text-[12px] text-subtle">
            <MessageSquarePlus size={13} /> Push on the verdict — change a fact, or put one member on the spot.
          </p>
        )}
      </div>
    </section>
  );
}

export function Verdict() {
  const s = useSession();
  const steps = useSession((s0) => s0.checkedSteps);
  const setState = useSession((s0) => s0.set);

  if (s.verdictState === 'loading') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4">
        <Spinner className="text-vermilion" />
        <p className="text-[13.5px] text-muted">The council is weighing everything that was said…</p>
      </div>
    );
  }

  if (s.verdictState === 'failed' || !s.verdict) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="max-w-[420px] text-[13.5px] text-muted">The council could not agree on how to say it. Try once more.</p>
        <Button onClick={() => void goVerdict()}>
          <RotateCcw size={14} /> Try again
        </Button>
      </div>
    );
  }

  const verdict = s.verdict;
  const localized = s.verdictLocalized;
  const L = (localizedField: string | undefined | null, original: string) => localizedField ?? original;
  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-5 px-4 pb-16 pt-6">
      <section className="card animate-rise rounded-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-vermilion">
              The council’s verdict{s.lang !== 'en-IN' ? ` · ${langName(s.lang)}` : ''}
            </p>
            <h1 className="mt-1.5 font-display text-[24px] font-semibold leading-tight text-ink sm:text-[28px]">
              {L(localized?.headline, verdict.headline)}
            </h1>
            <p className="mt-3 max-w-[760px] text-[14px] leading-relaxed text-muted">{L(localized?.conclusion, verdict.conclusion)}</p>
          </div>
          <Button kind="line" onClick={() => newSession()} className="shrink-0">
            <RotateCcw size={13} /> New session
          </Button>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <TrajectoryChart />

        <div className="space-y-5">
          <section className="card rounded-2xl p-4">
            <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-subtle">
              <Check size={14} className="text-sage" /> What settled
            </h2>
            <ul className="mt-2.5 space-y-1.5">
              {verdict.agreements.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-[13.5px] leading-relaxed text-ink">
                  <CircleCheck size={15} className="mt-0.5 shrink-0 text-sage" aria-hidden />
                  {L(localized?.agreements?.[i], item)}
                </li>
              ))}
            </ul>
          </section>

          <section className="card rounded-2xl border-vermilion/30 p-4">
            <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-subtle">
              <X size={14} className="text-vermilion" /> Still open
            </h2>
            <ul className="mt-2.5 space-y-2.5">
              {verdict.disagreements.map((item, i) => (
                <li key={i} className="rounded-xl bg-vermilion-soft/50 p-2.5">
                  <p className="text-[12px] font-semibold text-vermilion-deep">
                    {item.between.join(' ↔ ')} · {item.topic}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink">{L(localized?.disagreements?.[i]?.detail, item.detail)}</p>
                </li>
              ))}
              {!verdict.disagreements.length && (
                <li className="text-[13px] text-muted">The table genuinely converged — no live disagreements remained.</li>
              )}
            </ul>
          </section>
        </div>
      </div>

      <section className="card rounded-2xl p-4">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-subtle">Next steps you can check off</h2>
        <ul className="mt-2.5 space-y-1">
          {verdict.next_steps.map((step, i) => (
            <li key={i}>
              <button
                onClick={() => setState({ checkedSteps: { ...steps, [i]: !steps[i] } })}
                className="flex w-full items-start gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-sunken"
              >
                <span
                  className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border"
                  style={{
                    borderColor: steps[i] ? 'var(--sage)' : 'var(--line-strong)',
                    background: steps[i] ? 'var(--sage)' : 'transparent',
                  }}
                >
                  {steps[i] && <Check size={12} className="text-white" />}
                </span>
                <span className={`text-[13.5px] leading-relaxed ${steps[i] ? 'text-subtle line-through' : 'text-ink'}`}>
                  {L(localized?.next_steps?.[i], step)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <Followups />
    </div>
  );
}
