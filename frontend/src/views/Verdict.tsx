/** Verdict: calm, uncluttered editorial report with clean tabs (Summary · Mind shifts · Follow-up). */
import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CircleCheck,
  Gavel,
  MessageSquarePlus,
  PartyPopper,
  RotateCcw,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { TrajectoryChart } from '../components/TrajectoryChart';
import { AvatarArt } from '../components/avatars';
import { Button, Spinner } from '../components/ui';
import { askFollowup, goVerdict, newSession } from '../lib/director';
import { averageStance, optionColor, personaColor, personaTint, pct, shiftsBetween, signed } from '../lib/format';
import { wavesUpTo } from '../lib/selectors';
import { langName } from '../lib/lang';
import { useSession } from '../lib/store';
import { twMerge } from '../components/tw';

type Tab = 'summary' | 'shifts' | 'followup';

function FollowupShiftPills({ waveId }: { waveId: string }) {
  const s = useSession();
  const waves = [...wavesUpTo(s, s.slots.length - 1), ...s.followups.map((f) => f.wave)];
  const index = waves.findIndex((w) => w.id === waveId);
  if (index <= 0) return null;
  const shifts = shiftsBetween(waves[index - 1], waves[index], s.options);
  if (!shifts.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {shifts.map((shift) => {
        const pi = Math.max(0, s.personas.findIndex((p) => p.id === shift.personaId));
        return (
          <button
            key={`${shift.personaId}:${shift.option.id}`}
            onClick={() => useSession.getState().set({ traceFor: shift.personaId })}
            className="font-mono-num cursor-pointer rounded-full border border-line-strong bg-raised px-2 py-0.5 text-[10.5px] font-semibold transition-colors hover:border-vermilion/60"
          >
            <span style={{ color: personaColor(pi) }}>{s.personas[pi]?.name}</span>{' '}
            <span
              style={{
                color: optionColor(
                  s.options.findIndex((o) => o.id === shift.option.id),
                  s.options.length,
                ),
              }}
            >
              {signed(shift.delta)}%
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Verdict() {
  const s = useSession();
  const steps = useSession((s0) => s0.checkedSteps);
  const setState = useSession((s0) => s0.set);
  const [tab, setTab] = useState<Tab>('summary');
  const [whatIf, setWhatIf] = useState('');

  const finalWave = useMemo(() => {
    const waves = [...wavesUpTo(s, s.slots.length - 1), ...s.followups.map((f) => f.wave)];
    return waves.at(-1) ?? s.baseline;
  }, [s]);

  const finalAvg = useMemo(
    () => averageStance(s.personas, finalWave?.stances, s.options),
    [s.personas, finalWave, s.options],
  );

  const leadOption = useMemo(
    () =>
      s.options.reduce(
        (best, o, i) => ((finalAvg[o.id] ?? 0) > (finalAvg[best.option.id] ?? 0) ? { option: o, index: i } : best),
        { option: s.options[0], index: 0 },
      ),
    [s.options, finalAvg],
  );

  const biggestMover = useMemo(() => {
    const waves = [...wavesUpTo(s, s.slots.length - 1), ...s.followups.map((f) => f.wave)];
    const start = waves[0];
    const end = waves.at(-1);
    if (!start || !end || start.id === end.id) return null;
    let best: { personaId: string; index: number; delta: number; optionIndex: number } | null = null;
    s.personas.forEach((p, idx) => {
      s.options.forEach((o, oi) => {
        const d = (end.stances[p.id]?.[o.id] ?? 0) - (start.stances[p.id]?.[o.id] ?? 0);
        if (!best || Math.abs(d) > Math.abs(best.delta)) {
          best = { personaId: p.id, index: idx, delta: d, optionIndex: oi };
        }
      });
    });
    return best && Math.abs((best as { delta: number }).delta) >= 0.01
      ? (best as { personaId: string; index: number; delta: number; optionIndex: number })
      : null;
  }, [s]);

  if (s.verdictState === 'loading') {
    return (
      <div className="stage-bg flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center gap-3 px-4 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-vermilion/40 bg-vermilion-soft text-vermilion">
          <Gavel size={22} className="animate-float-soft" />
        </span>
        <Spinner className="text-vermilion" />
        <p className="font-display text-[28px] text-ink">Weighing the final record…</p>
      </div>
    );
  }

  if (s.verdictState === 'failed' || !s.verdict) {
    return (
      <div className="stage-bg flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="font-display text-[28px] text-ink">Could not finalize the verdict.</p>
        <p className="max-w-[400px] text-[13.5px] text-muted">Give the council another moment to write it up.</p>
        <Button onClick={() => void goVerdict()}>
          <RotateCcw size={14} /> Try again
        </Button>
      </div>
    );
  }

  const verdict = s.verdict;
  const localized = s.verdictLocalized;
  const L = (localizedField: string | undefined | null, original: string) => localizedField ?? original;

  const doneCount = verdict.next_steps.filter((_, i) => steps[i]).length;
  const allDone = verdict.next_steps.length > 0 && doneCount === verdict.next_steps.length;
  const donePct = verdict.next_steps.length ? Math.round((doneCount / verdict.next_steps.length) * 100) : 0;

  return (
    <div className="stage-bg min-h-[calc(100dvh-4rem)]">
      <div className="mx-auto w-full max-w-[920px] px-5 pb-20 pt-8">
        {/* CALM, SPACIOUS VERDICT HERO */}
        <header className="animate-rise text-center">
          <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-vermilion/30 bg-vermilion-soft px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-vermilion-deep">
            <Gavel size={12} /> The verdict{s.lang !== 'en-IN' ? ` · ${langName(s.lang)}` : ''}
          </span>

          <h1 className="mx-auto mt-4 max-w-[780px] font-display text-[38px] leading-[1.06] tracking-[-0.02em] text-ink sm:text-[52px]">
            {L(localized?.headline, verdict.headline)}
          </h1>

          <p className="mx-auto mt-4 max-w-[660px] text-[15.5px] leading-relaxed text-muted">
            {L(localized?.conclusion, verdict.conclusion)}
          </p>

          {/* Compact room split strip */}
          {leadOption.option && (
            <div className="mx-auto mt-6 max-w-[460px]">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-sunken">
                {s.options.map((option, i) => (
                  <div
                    key={option.id}
                    className="h-full transition-all duration-700"
                    style={{ width: `${pct(finalAvg[option.id])}%`, background: optionColor(i, s.options.length) }}
                  />
                ))}
              </div>
              <div className="font-mono-num mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11.5px]">
                {s.options.map((option, i) => (
                  <span key={option.id} className="inline-flex items-center gap-1.5 text-muted">
                    <span className="h-2 w-2 rounded-full" style={{ background: optionColor(i, s.options.length) }} />
                    <span className="font-medium text-ink">{option.short}</span>
                    <span>{pct(finalAvg[option.id])}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </header>

        {/* CLEAN SEGMENTED TAB SWITCHER */}
        <div className="mt-9 flex justify-center">
          <div className="glass inline-flex items-center gap-1 rounded-full p-1">
            {(
              [
                { id: 'summary', label: 'Summary' },
                { id: 'shifts', label: 'Mind shifts' },
                { id: 'followup', label: `Follow-up${s.followups.length ? ` (${s.followups.length})` : ''}` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={twMerge(
                  'cursor-pointer rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-all',
                  tab === item.id ? 'bg-vermilion text-white shadow-xs' : 'text-muted hover:text-ink',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: SUMMARY (clean & airy) */}
        {tab === 'summary' && (
          <div className="animate-rise mt-7 space-y-6">
            <div className="grid gap-5 md:grid-cols-2">
              <section className="card rounded-2xl p-6">
                <h2 className="font-mono-num flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-sage">
                  <Check size={14} /> What settled
                </h2>
                <ul className="mt-4 space-y-3">
                  {verdict.agreements.map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-[14px] leading-relaxed text-ink">
                      <CircleCheck size={16} className="mt-0.5 shrink-0 text-sage" aria-hidden />
                      {L(localized?.agreements?.[i], item)}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="card rounded-2xl p-6">
                <h2 className="font-mono-num flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-vermilion">
                  <X size={14} /> Still open
                </h2>
                <ul className="mt-4 space-y-3">
                  {verdict.disagreements.map((item, i) => (
                    <li key={i} className="rounded-xl bg-vermilion-soft/45 p-3.5">
                      <p className="font-mono-num text-[11px] font-semibold text-vermilion-deep">
                        {item.between.join(' ↔ ')} · {item.topic}
                      </p>
                      <p className="mt-1 text-[13.5px] leading-relaxed text-ink">
                        {L(localized?.disagreements?.[i]?.detail, item.detail)}
                      </p>
                    </li>
                  ))}
                  {!verdict.disagreements.length && (
                    <li className="text-[14px] text-muted">The table genuinely converged.</li>
                  )}
                </ul>
              </section>
            </div>

            {/* Actionable checklist */}
            <section className="card rounded-2xl p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
                  Next steps
                </h2>
                <span className="font-mono-num text-[12px] text-muted">
                  {doneCount} / {verdict.next_steps.length} done
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-sunken">
                <div
                  className="h-full rounded-full bg-sage transition-all duration-500"
                  style={{ width: `${donePct}%` }}
                />
              </div>

              <ul className="mt-3 divide-y divide-line">
                {verdict.next_steps.map((step, i) => {
                  const checked = !!steps[i];
                  return (
                    <li key={i}>
                      <button
                        onClick={() => setState({ checkedSteps: { ...steps, [i]: !checked } })}
                        className="flex w-full cursor-pointer items-start gap-3 py-3 text-left transition-colors hover:opacity-90"
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            checked ? 'animate-check-pop border-sage bg-sage text-white' : 'border-line-strong bg-raised'
                          }`}
                        >
                          {checked && <Check size={13} strokeWidth={2.5} />}
                        </span>
                        <span className={`text-[14.5px] leading-relaxed ${checked ? 'text-subtle line-through' : 'text-ink'}`}>
                          {L(localized?.next_steps?.[i], step)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {allDone && (
                <div className="animate-rise mt-3 flex items-center gap-2 rounded-xl bg-sage-soft px-3.5 py-2.5 text-[13px] font-semibold text-sage">
                  <PartyPopper size={16} /> Every step checked off.
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: MIND SHIFTS (full room for the chart) */}
        {tab === 'shifts' && (
          <div className="animate-rise mt-7 space-y-5">
            {biggestMover && (
              <button
                onClick={() => setState({ traceFor: biggestMover.personaId })}
                className="card group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl p-4 text-left transition-colors hover:border-vermilion/50"
              >
                <AvatarArt
                  avatarId={s.avatarIds[biggestMover.personaId] ?? 'a01'}
                  background={personaTint(biggestMover.index)}
                  className="h-10 w-10 shrink-0"
                />
                <div className="flex-1">
                  <p className="font-mono-num flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-vermilion">
                    <TrendingUp size={11} /> Biggest shift
                  </p>
                  <p className="font-mono-num mt-0.5 text-[14px] font-semibold text-ink">
                    {s.personas[biggestMover.index]?.name}{' '}
                    <span style={{ color: optionColor(biggestMover.optionIndex, s.options.length) }}>
                      {signed(biggestMover.delta)}%
                    </span>{' '}
                    <span className="font-sans font-normal text-muted">
                      toward {s.options[biggestMover.optionIndex]?.short}
                    </span>
                  </p>
                </div>
                <ArrowRight size={15} className="text-subtle transition-transform group-hover:translate-x-0.5" />
              </button>
            )}

            <TrajectoryChart />
          </div>
        )}

        {/* TAB 3: FOLLOW-UP (focused, zero clutter) */}
        {tab === 'followup' && (
          <div className="animate-rise mt-7">
            <section className="card rounded-2xl p-6">
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  value={whatIf}
                  onChange={(event) => setWhatIf(event.target.value)}
                  placeholder='Ask a "what if" — e.g. "what if I waited 6 months?"'
                  className="h-11 w-full rounded-xl border border-line bg-sunken/40 px-4 text-[14px] text-ink placeholder:text-subtle outline-none focus:border-vermilion/70 focus:ring-2 focus:ring-vermilion/15"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && whatIf.trim().length >= 4) {
                      void askFollowup('whatif', whatIf, null);
                      setWhatIf('');
                    }
                  }}
                />
                <Button
                  disabled={s.followupBusy || whatIf.trim().length < 4}
                  onClick={() => {
                    void askFollowup('whatif', whatIf, null);
                    setWhatIf('');
                  }}
                  className="h-11 shrink-0 px-6"
                >
                  <Sparkles size={14} /> Ask
                </Button>
              </div>

              <div className="mt-5 border-t border-line pt-4">
                <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
                  Or call on a member
                </span>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {s.personas.map((persona, index) => (
                    <button
                      key={persona.id}
                      disabled={s.followupBusy}
                      onClick={() => void askFollowup('callon', '', persona.id)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line bg-sunken/40 py-1 pl-1 pr-3 text-[12.5px] font-medium text-ink transition-all hover:border-vermilion/50 hover:bg-vermilion-soft/40 disabled:opacity-45"
                    >
                      <AvatarArt
                        avatarId={s.avatarIds[persona.id] ?? 'a01'}
                        background={personaTint(index)}
                        className="h-6 w-6 shrink-0"
                      />
                      {persona.name}
                    </button>
                  ))}
                </div>
              </div>

              {s.followupBusy && (
                <p className="font-mono-num mt-4 flex items-center gap-2 text-[11.5px] text-vermilion">
                  <Spinner className="text-vermilion" /> Re-scoring room…
                </p>
              )}

              <div className="mt-5 space-y-3">
                {s.followups.map((followup) => {
                  const index = Math.max(0, s.personas.findIndex((p) => p.id === followup.turn.speaker_id));
                  return (
                    <article
                      key={followup.turn.id}
                      className="animate-rise rounded-xl border border-line bg-sunken/30 p-4"
                      style={{ borderLeft: `3px solid ${personaColor(index)}` }}
                    >
                      <header className="flex flex-wrap items-center gap-2">
                        <AvatarArt
                          avatarId={s.avatarIds[followup.turn.speaker_id] ?? 'a01'}
                          background={personaTint(index)}
                          className="h-6 w-6 shrink-0"
                        />
                        <span className="text-[13px] font-semibold text-ink">{s.personas[index]?.name}</span>
                        {followup.question && (
                          <span className="truncate text-[12px] italic text-subtle">“{followup.question}”</span>
                        )}
                      </header>
                      <p className="mt-2 text-[14px] leading-relaxed text-ink">
                        {followup.localized ?? followup.turn.text}
                      </p>
                      <FollowupShiftPills waveId={followup.wave.id} />
                    </article>
                  );
                })}

                {!s.followups.length && !s.followupBusy && (
                  <p className="flex items-center gap-1.5 text-[12.5px] text-subtle">
                    <MessageSquarePlus size={14} /> Responses re-score the table and update the Mind shifts chart.
                  </p>
                )}
              </div>
            </section>
          </div>
        )}

        <div className="mt-10 flex justify-center">
          <Button kind="line" onClick={() => newSession()}>
            <RotateCcw size={13} /> Start a new council
          </Button>
        </div>
      </div>
    </div>
  );
}
