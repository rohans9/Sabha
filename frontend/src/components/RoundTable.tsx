/** The oval table: seats fill one by one, stance rings re-score, arcs carry replies, You joins for the check-in. */
import type { ReactNode } from 'react';
import { AvatarArt } from './avatars';
import { optionColor, personaTint, signed, type Shift } from '../lib/format';
import { currentShifts, currentWave, estimating } from '../lib/selectors';
import { useSession } from '../lib/store';
import { twMerge } from './tw';

const RX = 41;
const RY = 38;

/** Seat `i` of `n`, spread left → top → right. Percent coordinates, so SVG and HTML share one space. */
function seatPos(i: number, n: number): { x: number; y: number } {
  const angle = n === 1 ? 90 : 165 - (150 * i) / (n - 1);
  const rad = (angle * Math.PI) / 180;
  return { x: 50 + RX * Math.cos(rad), y: 50 - RY * Math.sin(rad) };
}

const YOU = { x: 50, y: 90 };

const R = 17.2;
const CIRC = 2 * Math.PI * R;

/** One arc per option around the avatar; lengths are the current probabilities. */
function StanceRing({
  stance,
  optionIds,
  colors,
  shimmer,
}: {
  stance?: Record<string, number>;
  optionIds: string[];
  colors: string[];
  shimmer?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={twMerge('pointer-events-none absolute -inset-[5px]', shimmer && 'estimating rounded-full')}
      aria-hidden
    >
      {!stance ? (
        <circle cx="20" cy="20" r={R} fill="none" stroke="var(--line-strong)" strokeWidth="2" opacity="0.4" strokeDasharray="3 5" />
      ) : (
        <RingSegments stance={stance} optionIds={optionIds} colors={colors} />
      )}
    </svg>
  );
}

function RingSegments({
  stance,
  optionIds,
  colors,
}: {
  stance: Record<string, number>;
  optionIds: string[];
  colors: string[];
}) {
  let acc = 0;
  return (
    <>
      <circle cx="20" cy="20" r={R} fill="none" stroke="var(--line-strong)" strokeWidth="2.4" opacity="0.55" />
      {optionIds.map((id, i) => {
        const p = Math.max(0, Math.min(1, stance[id] ?? 0));
        const seg = p * CIRC;
        const el = (
          <circle
            key={id}
            cx="20" cy="20" r={R} fill="none"
            stroke={colors[i] ?? 'var(--sage)'}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${Math.max(0.1, seg - 1.6).toFixed(2)} ${(CIRC - seg + 1.6).toFixed(2)}`}
            strokeDashoffset={(-acc).toFixed(2)}
            transform="rotate(-90 20 20)"
            className="transition-all duration-700 ease-out"
          />
        );
        acc += seg;
        return el;
      })}
    </>
  );
}

interface SeatProps {
  personaId: string;
  index: number;
  count: number;
  halo: boolean;
  targeted: boolean;
  shift: Shift | null;
  shiftColor: string | null;
  stance: Record<string, number> | undefined;
  optionIds: string[];
  colors: string[];
  shimmer: boolean;
  onClick?: () => void;
}

function Seat({ personaId, index, count, halo, targeted, shift, shiftColor, stance, optionIds, colors, shimmer, onClick }: SeatProps) {
  const avatarId = useSession((s) => s.avatarIds[personaId]);
  const persona = useSession((s) => s.personas.find((p) => p.id === personaId));
  const pos = seatPos(index, count);
  return (
    <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos.x}%`, top: `${pos.y}%` }}>
      <div className="animate-rise relative flex flex-col items-center">
        {halo && <span className="animate-halo absolute -inset-1.5 rounded-full bg-vermilion/35" aria-hidden />}
        <button
          onClick={onClick}
          title={persona ? `${persona.name} — ${persona.role}` : ''}
          className={twMerge('relative h-14 w-14 rounded-full transition-transform', onClick && 'cursor-pointer hover:scale-[1.04]')}
        >
          <AvatarArt avatarId={avatarId ?? 'a01'} background={personaTint(index)} className="h-full w-full" />
          {targeted && (
            <span className="pointer-events-none absolute -inset-[6px] rounded-full border-2 border-dashed border-vermilion/80" aria-hidden />
          )}
          <StanceRing stance={stance} optionIds={optionIds} colors={colors} shimmer={shimmer} />
        </button>
        <div className="mt-1 max-w-[88px] truncate text-center text-[11px] font-medium text-ink">{persona?.name}</div>
        {shift && shiftColor && (
          <div
            key={`${shift.option.id}:${shift.delta.toFixed(3)}`}
            className="animate-flash animate-rise tnum absolute -bottom-4 rounded-full border border-line bg-raised px-1.5 py-px text-[10px] font-semibold"
            style={{ color: shiftColor }}
          >
            {signed(shift.delta)}
          </div>
        )}
      </div>
    </div>
  );
}

function YouSeat({ active }: { active: boolean }) {
  return (
    <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${YOU.x}%`, top: `${YOU.y}%` }}>
      <div className="relative flex flex-col items-center">
        {active && (
          <>
            <span className="animate-ripple absolute -inset-2 rounded-full bg-vermilion/25" aria-hidden />
            <span className="animate-ripple absolute -inset-2 rounded-full bg-vermilion/20" style={{ animationDelay: '0.6s' }} aria-hidden />
          </>
        )}
        <div
          className={twMerge(
            'flex h-11 w-11 items-center justify-center rounded-full border-2 border-dashed text-[11px] font-semibold transition-colors',
            active ? 'border-vermilion bg-vermilion-soft text-vermilion-deep' : 'border-line-strong text-subtle',
          )}
        >
          You
        </div>
      </div>
    </div>
  );
}

/** Speaking arc speaker → target with a travelling spark. */
function SpeakArc({ from, to }: { from: { x: number; y: number }; to: { x: number; y: number } }) {
  const cx = (from.x + to.x) / 2 + (50 - (from.x + to.x) / 2) * 0.28;
  const cy = (from.y + to.y) / 2 + (46 - (from.y + to.y) / 2) * 0.28;
  const d = `M ${from.x.toFixed(2)} ${from.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
      <path
        d={d}
        fill="none"
        stroke="var(--vermilion)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="5 7"
        className="animate-arc"
        vectorEffect="non-scaling-stroke"
        opacity="0.85"
      />
      <circle r="2.6" fill="var(--vermilion)">
        <animateMotion dur="1.3s" repeatCount="indefinite" path={d} />
      </circle>
    </svg>
  );
}

export function RoundTable({ center }: { center?: ReactNode }) {
  const s = useSession();
  const count = s.personas.length;
  const visible = s.view === 'assembling' ? Math.max(0, s.seated) : count;
  const wave = currentWave(s);
  const shifts = currentShifts(s);
  const slot = s.slots[s.reveal];
  const speakerId = s.view === 'debate' && slot && slot.status !== 'failed' ? slot.speakerId : null;
  const targetId = s.view === 'debate' && slot && (slot.status === 'streaming' || slot.status === 'ready') ? slot.targetId : null;
  const introId = s.view === 'intros' ? (s.personas[s.introIndex]?.id ?? null) : null;
  const haloId = speakerId ?? introId;
  const checkinLive = ['asking', 'submitting', 'answered'].includes(s.checkinState);
  const asker = checkinLive ? (s.checkin?.asked_by ?? null) : null;
  const stances = wave?.stances ?? s.baseline?.stances;
  const shimmer = estimating(s);
  const optionIds = s.options.map((o) => o.id);
  const colors = s.options.map((_, i) => optionColor(i, s.options.length));

  const haloPos = haloId ? s.personas.findIndex((p) => p.id === haloId) : -1;
  const targetPos = targetId ? s.personas.findIndex((p) => p.id === targetId) : -1;
  const askerPos = asker ? s.personas.findIndex((p) => p.id === asker) : -1;

  const openTrace = (personaId: string) => () => {
    if (s.baseline || wave) useSession.getState().set({ traceFor: personaId });
  };

  return (
    <div className="relative mx-auto aspect-[10/8.6] w-full max-w-[680px] select-none">
      <div className="table-surface absolute left-1/2 top-[46%] h-[58%] w-[76%] -translate-x-1/2 -translate-y-1/2 rounded-[50%]" />

      {/* reply arcs under the seats */}
      {haloPos >= 0 && targetPos >= 0 && <SpeakArc from={seatPos(haloPos, count)} to={seatPos(targetPos, count)} />}
      {askerPos >= 0 && <SpeakArc from={YOU} to={seatPos(askerPos, count)} />}

      {s.personas.slice(0, visible).map((persona, index) => {
        const shift = shifts.find((x) => x.personaId === persona.id) ?? null;
        const shiftColor = shift ? colors[s.options.findIndex((o) => o.id === shift.option.id)] ?? null : null;
        return (
          <Seat
            key={persona.id}
            personaId={persona.id}
            index={index}
            count={count}
            halo={haloId === persona.id}
            targeted={targetId === persona.id || asker === persona.id}
            shift={shift}
            shiftColor={shiftColor}
            stance={stances?.[persona.id]}
            optionIds={optionIds}
            colors={colors}
            shimmer={shimmer}
            onClick={openTrace(persona.id)}
          />
        );
      })}
      {s.view !== 'assembling' && <YouSeat active={checkinLive} />}

      {center && (
        <div className="absolute left-1/2 top-[46%] w-[47%] min-w-[260px] max-w-[350px] -translate-x-1/2 -translate-y-1/2">
          {center}
        </div>
      )}
    </div>
  );
}
