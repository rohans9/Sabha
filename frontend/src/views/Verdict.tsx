/** Verdict v2: Editorial Decision Dossier — oversized hero split, bento telemetry, numbered action protocol. */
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

const WHATIF_IDEAS = [
  'What if I waited six months first?',
  'What if money were no constraint?',
  'What if I tested a small reversible step?',
];

function Followups() {
  const s = useSession();
  const [whatIf, setWhatIf] = useState('');

  return (
    <section className="card rounded-[24px] p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
          Follow-up terminal
        </h2>
        <span className="text-[12px] text-subtle">Change a fact or put a seat on the spot</span>
      </div>

      <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
        <input
          value={whatIf}
          onChange={(event) => setWhatIf(event.target.value)}
          placeholder='Ask a "what if" — e.g. "what if the timeline moved up?"'
          className="h-10 w-full rounded-xl border border-line bg-sunken/40 px-3.5 text-[13.5px] text-ink placeholder:text-subtle outline-none focus:border-vermilion/70 focus:ring-2 focus:ring-vermilion/15"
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
          className="shrink-0"
        >
          <Sparkles size={14} /> Run what-if
        </Button>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {WHATIF_IDEAS.map((idea) => (
          <button
            key={idea}
            onClick={() => setWhatIf(idea)}
            className="cursor-pointer rounded-full border border-line bg-raised/70 px-2.5 py-1 text-[11px] text-muted hover:border-line-strong hover:text-ink"
          >
            {idea}
          </button>
        ))}
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
          Call on a seat
        </span>
        <div className="mt-2 flex flex-wrap gap-2">
          {s.personas.map((persona, index) => (
            <button
              key={persona.id}
              disabled={s.followupBusy}
              onClick={() => void askFollowup('callon', '', persona.id)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line bg-sunken/45 py-1 pl-1 pr-3 text-[12px] font-semibold text-ink transition-all hover:border-vermilion/60 hover:bg-vermilion-soft/45 disabled:opacity-45"
            >
              <AvatarArt
                avatarId={s.avatarIds[persona.id] ?? 'a01'}
                background={personaTint(index)}
                className="h-6 w-6 shrink-0"
              />
              {persona.name}
              <ArrowRight size={12} className="text-subtle" />
            </button>
          ))}
        </div>
      </div>

      {s.followupBusy && (
        <p className="font-mono-num mt-4 flex items-center gap-2 text-[11.5px] uppercase tracking-[0.1em] text-vermilion">
          <Spinner className="text-vermilion" /> Re-scoring room…
        </p>
      )}

      <div className="mt-4 space-y-2.5">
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
                <span className="font-mono-num rounded bg-sunken px-1.5 py-px text-[9.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                  {followup.kind === 'whatif' ? 'what if' : 'called on'}
                </span>
                {followup.question && (
                  <span className="truncate text-[11.5px] italic text-subtle">“{followup.question}”</span>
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
          <p className="flex items-center gap-1.5 text-[12px] text-subtle">
            <MessageSquarePlus size={13} /> Every response re-scores the room and updates the trajectory above.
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

  const finalWave = useMemo(() => {
    const waves = [...wavesUpTo(s, s.slots.length - 1), ...s.followups.map((f) => f.wave)];
    return waves.at(-1) ?? s.baseline;
  }, [s]);

  const finalAvg = useMemo(
    () => averageStance(s.personas, finalWave?.stances, s.options),
    [s.personas, finalWave, s.options],
  );

  const leadOption = useMemo(() => {
    return s.options.reduce(
      (best, o, i) => ((finalAvg[o.id] ?? 0) > (finalAvg[best.option.id] ?? 0) ? { option: o, index: i } : best),
      { option: s.options[0], index: 0 },
    );
  }, [s.options, finalAvg]);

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
      <div className="stage-bg flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center gap-3 px-4 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full border border-vermilion/40 bg-vermilion-soft text-vermilion">
          <Gavel size={24} className="animate-float-soft" />
        </span>
        <Spinner className="text-vermilion" />
        <p className="font-display text-[28px] text-ink">Weighing the final record…</p>
        <p className="text-[13.5px] text-subtle">Separating consensus from unresolved fault lines.</p>
      </div>
    );
  }

  if (s.verdictState === 'failed' || !s.verdict) {
    return (
      <div className="stage-bg flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="font-display text-[28px] text-ink">Could not finalize the verdict.</p>
        <p className="max-w-[420px] text-[13.5px] text-muted">Nothing was lost — give the council another moment.</p>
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
    <div className="stage-bg min-h-[calc(100dvh-3.5rem)]">
      <div className="mx-auto w-full max-w-[1200px] space-y-5 px-4 pb-16 pt-7 sm:px-6">
        {/* HERO BENTO COVER */}
        <section className="card animate-rise rounded-[28px] p-6 sm:p-8">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full bg-vermilion-soft px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-vermilion-deep">
                  <Gavel size={12} /> Final verdict{s.lang !== 'en-IN' ? ` · ${langName(s.lang)}` : ''}
                </span>
                <button
                  onClick={() => newSession()}
                  className="font-mono-num inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-sunken/60 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted hover:text-ink"
                >
                  <RotateCcw size={11} /> New council
                </button>
              </div>
              <h1 className="mt-4 font-display text-[38px] leading-[1.04] tracking-[-0.02em] text-ink sm:text-[52px]">
                {L(localized?.headline, verdict.headline)}
              </h1>
              <p className="mt-4 max-w-[700px] text-[15.5px] leading-relaxed text-muted">
                {L(localized?.conclusion, verdict.conclusion)}
              </p>
            </div>

            {/* Oversized lead percentage plate */}
            {leadOption.option && (
              <div className="rounded-2xl border border-line bg-sunken/45 p-5">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-subtle">
                  Leading stance
                </p>
                <div
                  className="font-mono-num mt-1 text-[60px] font-bold leading-none tracking-tight"
                  style={{ color: optionColor(leadOption.index, s.options.length) }}
                >
                  {pct(finalAvg[leadOption.option.id])}%
                </div>
                <p className="mt-1 text-[14px] font-semibold text-ink">{leadOption.option.label}</p>

                <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-bg">
                  {s.options.map((option, i) => (
                    <div
                      key={option.id}
                      className="h-full transition-all duration-700"
                      style={{ width: `${pct(finalAvg[option.id])}%`, background: optionColor(i, s.options.length) }}
                    />
                  ))}
                </div>
                <div className="font-mono-num mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-subtle">
                  {s.options.map((option, i) => (
                    <span key={option.id} style={{ color: optionColor(i, s.options.length) }}>
                      {option.short} {pct(finalAvg[option.id])}%
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {biggestMover && (
            <button
              onClick={() => setState({ traceFor: biggestMover.personaId })}
              className="group mt-6 flex w-full cursor-pointer flex-wrap items-center gap-3 rounded-2xl border border-line bg-sunken/35 px-4 py-3 text-left transition-all hover:border-vermilion/60 hover:bg-vermilion-soft/30 sm:w-auto"
            >
              <AvatarArt
                avatarId={s.avatarIds[biggestMover.personaId] ?? 'a01'}
                background={personaTint(biggestMover.index)}
                className="h-9 w-9 shrink-0"
              />
              <div>
                <p className="font-mono-num flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-vermilion">
                  <TrendingUp size={11} /> Biggest mind shift
                </p>
                <p className="font-mono-num mt-0.5 text-[13.5px] font-semibold text-ink">
                  {s.personas[biggestMover.index]?.name}{' '}
                  <span style={{ color: optionColor(biggestMover.optionIndex, s.options.length) }}>
                    {signed(biggestMover.delta)}%
                  </span>{' '}
                  <span className="font-sans font-normal text-muted">
                    toward {s.options[biggestMover.optionIndex]?.short}
                  </span>
                </p>
              </div>
              <ArrowRight size={15} className="ml-2 text-subtle transition-transform group-hover:translate-x-0.5" />
            </button>
          )}
        </section>

        {/* BENTO ROW: Trajectory + Consensus/Fault Lines */}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <TrajectoryChart />

          <div className="space-y-5">
            <section className="card rounded-[24px] p-5">
              <h2 className="font-mono-num flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-sage">
                <Check size={14} /> Consensus
              </h2>
              <ul className="mt-3 space-y-2.5">
                {verdict.agreements.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink">
                    <CircleCheck size={15} className="mt-0.5 shrink-0 text-sage" aria-hidden />
                    {L(localized?.agreements?.[i], item)}
                  </li>
                ))}
              </ul>
            </section>

            <section className="card rounded-[24px] border-vermilion/35 p-5">
              <h2 className="font-mono-num flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-vermilion">
                <X size={14} /> Unresolved fault lines
              </h2>
              <ul className="mt-3 space-y-2.5">
                {verdict.disagreements.map((item, i) => (
                  <li key={i} className="rounded-xl border border-vermilion/25 bg-vermilion-soft/40 p-3.5">
                    <p className="font-mono-num text-[11px] font-semibold text-vermilion-deep">
                      {item.between.join(' ↔ ')} · {item.topic}
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink">
                      {L(localized?.disagreements?.[i]?.detail, item.detail)}
                    </p>
                  </li>
                ))}
                {!verdict.disagreements.length && (
                  <li className="text-[13.5px] text-muted">
                    The table genuinely converged — no open fault lines remained.
                  </li>
                )}
              </ul>
            </section>
          </div>
        </div>

        {/* ACTION PROTOCOL CHECKLIST */}
        <section className="card rounded-[24px] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono-num text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle">
              Action protocol
            </h2>
            <span className="font-mono-num text-[12px] font-semibold text-ink">
              {doneCount}/{verdict.next_steps.length} complete
            </span>
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-sunken">
            <div
              className="h-full rounded-full bg-sage transition-all duration-500 ease-out"
              style={{ width: `${donePct}%` }}
            />
          </div>

          <ul className="mt-4 divide-y divide-line border-y border-line">
            {verdict.next_steps.map((step, i) => {
              const checked = !!steps[i];
              return (
                <li key={i}>
                  <button
                    onClick={() => setState({ checkedSteps: { ...steps, [i]: !checked } })}
                    className="flex w-full cursor-pointer items-start gap-3.5 py-3.5 text-left transition-colors hover:bg-sunken/35 px-2 -mx-2 rounded-lg"
                  >
                    <span className="font-mono-num mt-0.5 w-6 shrink-0 text-[11px] font-semibold text-subtle">
                      0{i + 1}
                    </span>
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        checked ? 'animate-check-pop border-sage bg-sage text-white' : 'border-line-strong bg-raised'
                      }`}
                    >
                      {checked && <Check size={13} strokeWidth={2.5} />}
                    </span>
                    <span
                      className={`text-[14.5px] leading-relaxed transition-colors ${
                        checked ? 'text-subtle line-through' : 'text-ink'
                      }`}
                    >
                      {L(localized?.next_steps?.[i], step)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {allDone && (
            <div className="animate-rise mt-4 flex items-center gap-2.5 rounded-xl border border-sage/40 bg-sage-soft px-4 py-3 text-[13.5px] font-semibold text-sage">
              <PartyPopper size={17} />
              Decision turned into action. Every step complete.
            </div>
          )}
        </section>

        <Followups />
      </div>
    </div>
  );
}
